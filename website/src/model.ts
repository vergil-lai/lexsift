import type { Options } from 'lexsift'

export const defaults = {
  unicode_nfkc: true,
  lowercase: true,
  remove_whitespace: true,
  remove_emoji: true,
  remove_punctuation: false,
  remove_symbols: false,
} satisfies Required<Options>

export type Config = {
  terms: string[]
  whitelist: string[]
  text: string
  replacement: string
  options: Required<Options>
}

export function scenarios(zh: boolean) {
  return [
    {
      name: zh ? '特殊字符干扰' : 'Character noise',
      terms: zh ? '广告\n免费\n中奖' : 'spam\nfree\nscam',
      whitelist: zh ? '免费开放' : 'freedom',
      text: zh ? '你已中🎁奖！点击免 费领取礼品。\n这条广 告声称活动免费开放。'
        : 'Claim your FREE gift today! This is not s p a m.\nWatch out for sc🎁am messages and enjoy your freedom.',
    },
    {
      name: zh ? '中文误判识别' : 'Chinese word boundaries',
      terms: '毒品\n色情\n做爱\n性交',
      whitelist: '',
      text: '这家消毒品牌通过了检测。\n警方查获了走私毒品。\n观察颜色情况。\n过滤色情图片。\n我今天给孩子做爱心早餐。\n他们在做爱。\n一次性交付。\n双方发生性交。',
    },
    {
      name: zh ? 'Unicode 规范化' : 'Unicode NFKC',
      terms: 'lexsift\noffice\n123',
      whitelist: '',
      text: 'ＬＥＸＳＩＦＴ   oﬃce   ①②③',
    },
    {
      name: zh ? '白名单过滤' : 'Whitelist filtering',
      terms: zh ? '微信' : 'bad',
      whitelist: zh ? '微信支付' : 'badminton',
      text: zh ? '支持微信支付，也可以添加微信咨询。' : 'A bad day for badminton is still a good day.',
    },
    {
      name: zh ? '重叠关键词匹配' : 'Overlapping keywords',
      terms: zh ? '南京\n南京市\n市长\n长江大桥' : 'web\nwebassembly\nassembly\nassemble',
      whitelist: '',
      text: zh ? '南京市长江大桥' : 'WebAssembly runs in a web browser.',
    },
  ]
}

export const languages = ['PHP Extension', 'PHP FFI', 'Python', 'Go', 'JavaScript'] as const
export type Language = typeof languages[number]

export const installs: Record<Language, string> = {
  'PHP Extension': 'pie install vergil-lai/lexsift',
  'PHP FFI': 'composer require vergil-lai/lexsift-ffi',
  Python: 'pip install lexsift',
  Go: 'go get github.com/vergil-lai/lexsift',
  JavaScript: 'npm install lexsift',
}
