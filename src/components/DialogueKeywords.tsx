import { Fragment } from 'react'

const KEYWORDS = /((?:별과 바람)|마법석|로웬|교환소|별(?!빛)|바람(?!의 협곡))/g

export function dialogueKeywords(text: string, visibleCount = text.length) {
  let offset = 0
  return text.split(KEYWORDS).map((part, index) => {
    const visible = part.slice(0, Math.max(0, visibleCount - offset))
    offset += part.length
    return index % 2 === 1 ? <u key={index}>{visible}</u> : <Fragment key={index}>{visible}</Fragment>
  })
}
