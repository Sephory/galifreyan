import { GeneratorPage } from './generator/GeneratorPage'
import { GuessPage } from './guess/GuessPage'
import { LearnPage } from './learn/LearnPage'

export function App() {
  const params = new URLSearchParams(window.location.search)
  if (params.has('learn')) {
    return <LearnPage />
  }
  if (params.has('guess')) {
    return <GuessPage />
  }
  // The generator is the default view.
  return <GeneratorPage />
}
