import { describe, expect, it } from 'bun:test'
import { samplesFor } from '../../resources/functions/requestSamples'

describe('a documented request in other languages', () => {
  it('keeps quotes, line breaks and other alphabets', () => {
    const body = { q: 'it\'s "50%" \\ $HOME `id`\nnext', on: true, off: null, list: [1.5, 'Ærø'] }
    const samples = samplesFor(`POST /v1/collections/a/search\nAuthorization: Bearer $SEARCHHQ_SEARCH_KEY\n\n${JSON.stringify(body)}`)!
    const sent = Bun.spawnSync(['sh', '-c', samples.curl.replace(/^curl[\s\S]*-d /, 'printf %s ')]).stdout.toString()
    expect(JSON.parse(sent)).toEqual(body)

    const literal = samples.javascript.match(/JSON\.stringify\(([\s\S]*)\),\n\}\)/)![1]!
    expect(JSON.parse(Bun.spawnSync([process.execPath, '-e', `console.log(JSON.stringify(${literal}))`]).stdout.toString())).toEqual(body)

    const python = samples.python.match(/json=([\s\S]*),\n\)/)![1]!
    expect(JSON.parse(Bun.spawnSync(['python3', '-c', `import json\nprint(json.dumps(${python}))`]).stdout.toString())).toEqual(body)
  })

  it('leaves code that is not a request alone', () => {
    expect(samplesFor('const a = 1')).toBeNull()
    expect(samplesFor('')).toBeNull()
  })
})
