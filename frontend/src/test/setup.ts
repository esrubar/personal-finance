import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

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
