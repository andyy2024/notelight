import { JSDOM } from 'jsdom'

globalThis.DOMParser = new JSDOM('').window.DOMParser
