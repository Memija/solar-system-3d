import { NotFoundPage } from './components/NotFoundPage';

const notFoundPage = new NotFoundPage();

window.addEventListener('beforeunload', () => {
    notFoundPage.dispose();
});

if (import.meta.hot) {
    import.meta.hot.dispose(() => {
        notFoundPage.dispose();
    });
}
