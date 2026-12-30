import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function sourcesIn(directory: string) {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter(name => /\.tsx?$/.test(name))
    .map(name => ({ file: directory + '/' + name, text: readFileSync(directory + '/' + name, 'utf8') }))
}

describe('implementation boundaries', () => {
  it('keeps SQL drivers and models out of routes and controllers', () => {
    const files = [...sourcesIn('api/src/routes'), ...sourcesIn('api/src/controllers')]
    for (const { file, text } of files) {
      expect(text, file).not.toMatch(/from ['"][^'"]*(?:\/models\/|\/database\/|mysql2)/)
    }
  })

  it('keeps frontend network requests in service modules', () => {
    for (const { file, text } of sourcesIn('frontend/src')) {
      if (!file.replaceAll('\\', '/').includes('/services/')) {
        expect(text, file).not.toMatch(/\b(?:fetch|getJson)\s*[<(]/)
      }
    }
  })
})
