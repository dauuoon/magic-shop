export function formatDialogue(text: string): string {
  return text.replace(/([.!?]+[”’"'」』]*)[ \t]+(?=\S)/g, '$1\n')
}
