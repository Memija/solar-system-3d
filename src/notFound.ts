import { NotFoundPage } from './components/NotFoundPage'

const notFoundPage = new NotFoundPage()

function cleanup(): void {
  window.removeEventListener('pagehide', onPageHide)
  notFoundPage.dispose()
}

function onPageHide(event: PageTransitionEvent): void {
  if (event.persisted) {
    return
  }
  cleanup()
}

window.addEventListener('pagehide', onPageHide)

if (import.meta.hot) {
  import.meta.hot.dispose(cleanup)
}
