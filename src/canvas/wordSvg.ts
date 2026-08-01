import { TokenizeError, tokenizeIpa } from '../gallifreyan/ipa/tokenize'
import { LayoutError } from '../gallifreyan/layout/consonantTemplates'
import { layoutWord } from '../gallifreyan/layout/layoutWord'
import { RenderOptions, renderLayers } from '../gallifreyan/render/toSvgString'

export interface WordSvg {
  /** full standalone <svg> string */
  svg: string
  /** inner markup (defs + body) without the root tag, for embedding */
  inner: string
  viewBox: { minX: number; minY: number; width: number; height: number }
}

export interface WordSvgError {
  error: string
  errorIndex?: number
}

const cache = new Map<string, WordSvg | WordSvgError>()

/**
 * Render a dotted-IPA word to SVG, memoized on every argument.
 * Returns a structured error for invalid input instead of throwing.
 *
 * `render` carries the extra renderer options (the learn module's accent
 * colours); `idPrefix` stays a separate positional argument because every
 * caller must supply one to keep mask ids unique.
 */
export function renderWordSvg(
  ipa: string,
  seed: number,
  startIndicator: boolean,
  idPrefix: string,
  render?: Omit<RenderOptions, 'idPrefix'>,
): WordSvg | WordSvgError {
  const key = `${ipa}|${seed}|${startIndicator}|${idPrefix}|${render ? JSON.stringify(render) : ''}`
  const hit = cache.get(key)
  if (hit) return hit

  let result: WordSvg | WordSvgError
  try {
    const word = tokenizeIpa(ipa)
    const layout = layoutWord(word, {
      seed: seed === 0 ? undefined : seed,
      startIndicator,
    })
    const svg = renderLayers(
      layout.layers,
      layout.discs,
      { ...render, idPrefix },
      layout.diphthongLinks,
    )
    const viewBoxMatch = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/)
    const [minX, minY, width, height] = viewBoxMatch!.slice(1).map(Number)
    const inner = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'))
    result = { svg, inner, viewBox: { minX, minY, width, height } }
  } catch (e) {
    if (e instanceof TokenizeError) {
      result = { error: e.message, errorIndex: e.index }
    } else if (e instanceof LayoutError) {
      result = { error: e.message }
    } else {
      throw e
    }
  }
  if (cache.size > 200) cache.clear()
  cache.set(key, result)
  return result
}

export function isWordSvgError(r: WordSvg | WordSvgError): r is WordSvgError {
  return 'error' in r
}
