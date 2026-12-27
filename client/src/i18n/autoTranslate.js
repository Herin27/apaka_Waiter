import { useUIStore } from '../store/useUIStore';
import { WORDS } from './words';

// Translates fixed screen text on every page. Text that is not in the list
// (dish names, people's names, numbers) is left as it is.
const dict = new Map(
  WORDS.trim().split('\n').map((line) => {
    const [en, gu, hi] = line.split('|');
    return [en.toLowerCase(), { gu, hi }];
  })
);
const memory = new WeakMap(); // node -> { key: { source, shown } }
const ATTRS = ['placeholder', 'title', 'label'];

const translate = (node, key, value, lang) => {
  const store = memory.get(node) || {};
  // If React wrote a new value, it becomes the new English source
  const source = store[key] && store[key].shown === value ? store[key].source : value;
  const clean = source.trim().replace(/\s+/g, ' ');
  const word = dict.get(clean.toLowerCase())?.[lang];
  const shown = word ? source.replace(source.trim(), word) : source;
  store[key] = { source, shown };
  memory.set(node, store);
  return shown;
};

const walk = (node, lang) => {
  if (node.nodeType === Node.TEXT_NODE) {
    if (['SCRIPT', 'STYLE', 'TEXTAREA'].includes(node.parentElement?.tagName)) return;
    const next = translate(node, 'text', node.nodeValue, lang);
    if (next !== node.nodeValue) node.nodeValue = next;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  // An option without a value attribute sends its text, so never change it
  if (node.tagName === 'OPTION' && !node.hasAttribute('value')) return;
  ATTRS.forEach((a) => {
    if (!node.hasAttribute(a)) return;
    const value = node.getAttribute(a);
    const next = translate(node, a, value, lang);
    if (next !== value) node.setAttribute(a, next);
  });
  node.childNodes.forEach((child) => walk(child, lang));
};

export function startAutoTranslate() {
  const run = (node) => walk(node, useUIStore.getState().language);
  new MutationObserver((changes) => {
    changes.forEach((c) => {
      if (c.type === 'childList') c.addedNodes.forEach(run);
      else run(c.target);
    });
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  useUIStore.subscribe(() => run(document.body));
  run(document.body);
}
