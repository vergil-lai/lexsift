import unittest
from concurrent.futures import ThreadPoolExecutor

from lexsift import Hit, Matcher, Options


class MatcherTest(unittest.TestCase):
    def test_normalization_and_whitelist(self):
        matcher = Matcher(["微信", "AB", "色情"], whitelist=["微信支付"])
        self.assertTrue(matcher.contains("Ａ B"))
        self.assertFalse(matcher.contains("微信支付"))
        self.assertFalse(matcher.contains("观察颜色情况"))
        self.assertTrue(matcher.contains("色情图片"))
        self.assertEqual(matcher.mask("微信支付，加微😊信ab"), "微信支付，加*")
        self.assertEqual(matcher.mask("微😊信", ""), "")
        self.assertEqual(matcher.mask("ab", "x\0y"), "x\0y")
        self.assertEqual(matcher.scan(""), [])

    def test_python_indices_and_overlaps(self):
        matcher = Matcher(["微信", "微", "信", "AB", "ab", "é"])
        text = "😀微😊信ab e\u0301"
        hits = matcher.scan(text)
        matcher.replace_terms([])
        self.assertEqual(
            [(h.term, h.text, h.start, h.end) for h in hits],
            [("微信", "微😊信", 1, 4), ("微", "微", 1, 2), ("信", "信", 3, 4),
             ("AB", "ab", 4, 6), ("é", "e\u0301", 7, 9)],
        )
        for hit in hits:
            self.assertIsInstance(hit, Hit)
            self.assertEqual(text[hit.start:hit.end], hit.text)

    def test_options_and_updates(self):
        opts = Options(lowercase=False, remove_punctuation=True)
        self.assertTrue(opts.unicode_nfkc)
        matcher = Matcher(["AB"], ["ABC"], options=opts)
        self.assertEqual(matcher.mask("ab Ａ-B ABC", "#"), "ab # ABC")
        for replace in (matcher.replace_terms, matcher.replace_whitelist):
            with self.assertRaises(ValueError):
                replace([" "])
        self.assertEqual(matcher.mask("AB ABC"), "* ABC")
        matcher.replace_whitelist([])
        self.assertEqual(matcher.mask("ABC"), "*C")
        matcher.replace_terms(["a\0b"])
        self.assertTrue(matcher.contains("a\0b"))

    def test_invalid_input(self):
        with self.assertRaises(ValueError):
            Matcher([""])
        with self.assertRaises(TypeError):
            Matcher("abc")
        with self.assertRaises(TypeError):
            Matcher([3])

    def test_shared_reads(self):
        matcher = Matcher(["abc"])
        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertTrue(all(pool.map(matcher.contains, ["A B C"] * 100)))
