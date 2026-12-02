// Al pulsar el icono de la extensión se abre la página de inicio en una pestaña nueva,
// incluso cuando "Usar como página de nueva pestaña" está desactivado en los ajustes.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html?force=1') });
});
