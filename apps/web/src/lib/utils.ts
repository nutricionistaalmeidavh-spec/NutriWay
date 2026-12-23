import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// A escala tipográfica própria (index.css: --text-caption/body/title) precisa ser
// reconhecida como tamanho de fonte; sem isso o merge a trata como cor e descarta
// classes como text-primary-foreground.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { 'font-size': [{ text: ['caption', 'body', 'title'] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
