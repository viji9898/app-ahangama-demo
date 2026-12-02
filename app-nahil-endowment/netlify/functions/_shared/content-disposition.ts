function encodeRfc5987Value(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  )
}

export function attachmentContentDisposition(filename: string): string {
  const basename = filename.split(/[\\/]/).pop() || 'document'
  const asciiFallback =
    basename
      .normalize('NFKD')
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\;]/g, '_')
      .trim() || 'document'

  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeRfc5987Value(
    basename,
  )}`
}
