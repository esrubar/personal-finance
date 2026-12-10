import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
// Mismo idioma de fechas que la app (main.tsx)
import '../config/locale';

afterEach(() => {
  cleanup();
});

// Ant Design usa matchMedia (responsive) y jsdom no lo implementa
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// antd 6 observa el tamaño de varios componentes (Popconfirm, Select...) y jsdom no lo implementa
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Algunos componentes de antd (Select, tablas) miden el DOM con getComputedStyle sobre pseudo-elementos
const { getComputedStyle } = window;
window.getComputedStyle = (elt: Element) => getComputedStyle(elt);

// jsdom (desde la 28) declara las propiedades CSS `animation`/`transition` y AnimationEvent, pero
// nunca lanza `animationend`/`transitionend`. antd (@rc-component/motion) los detecta, cree que hay
// animaciones y espera ese evento: message, modales... no llegan a quitarse del DOM. Al ocultarlos,
// antd no anima, como pasaba con jsdom 27. Tiene que ir antes de que se importe antd.
const cssStyle = Object.getPrototypeOf(document.createElement('div').style);
for (const prefix of ['', 'Webkit', 'Moz', 'ms', 'O']) {
  for (const prop of ['Animation', 'Transition']) {
    delete cssStyle[prefix ? `${prefix}${prop}` : prop.toLowerCase()];
  }
}
// @ts-expect-error se borra a propósito
delete window.AnimationEvent;
// @ts-expect-error se borra a propósito
delete window.TransitionEvent;
