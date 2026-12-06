import JSZip from 'jszip'

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function paragraphText(xml: string): string {
  const withTabs = xml
    .replace(/<w:tab\b[^>]*\/>/g, '<w:t>\t</w:t>')
    .replace(/<w:br\b[^>]*\/>/g, '<w:t>\n</w:t>')

  return Array.from(withTabs.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g))
    .map((match) => decodeXmlEntities(match[1]))
    .join('')
}

export async function extractParagraphs(buffer: Buffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(buffer)
  const documentFile = zip.file('word/document.xml')
  if (!documentFile) {
    throw new Error('El archivo no contiene word/document.xml')
  }

  const xml = await documentFile.async('string')
  const paragraphs: string[] = []

  for (const match of xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
    const text = paragraphText(match[1])
      .replace(/\r/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .trim()
    if (text) paragraphs.push(text)
  }

  return paragraphs
}
