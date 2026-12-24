import { Component, ElementRef, ViewEncapsulation, viewChild } from '@angular/core';

/** Styles for the documentation. Also embedded in the downloaded file, so it works on its own. */
export const DOC_CSS = `
.doc { max-width: 960px; margin: 0 auto; background: #fff; padding: 2rem 2.5rem; border-radius: 10px; color: #22252e; line-height: 1.55; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
.doc h1 { margin: 0; font-size: 2rem; color: var(--accent); }
.doc .doc-head p { margin: .2rem 0 1.5rem; color: #667; }
.doc h2 { margin: 2.2rem 0 .6rem; padding-bottom: .3rem; border-bottom: 2px solid var(--accent); font-size: 1.4rem; }
.doc h3 { margin: 1.5rem 0 .4rem; font-size: 1.1rem; }
.doc h4 { margin: 1.2rem 0 .3rem; color: #445; }
.doc code { background: #f0f1f5; padding: .1rem .35rem; border-radius: 4px; font-size: .9em; }
.doc pre { background: #1d1f27; color: #e6e8ef; padding: 1rem; border-radius: 8px; overflow-x: auto; }
.doc table.dt { width: 100%; border-collapse: collapse; margin: .6rem 0 1rem; box-shadow: none; font-size: .9rem; }
.doc table.dt th, .doc table.dt td { border: 1px solid #e1e3ea; padding: .5rem .65rem; text-align: left; vertical-align: top; }
.doc table.dt th { background: #f5f6f9; }
.doc .note { background: #fff6e0; border-left: 4px solid #f59e0b; padding: .6rem .8rem; border-radius: 4px; }
.doc .toc { background: #f7f8fb; border: 1px solid #e1e3ea; border-radius: 8px; padding: .8rem 1.2rem; margin-bottom: 1rem; }
.doc .toc ul { list-style: none; margin: .4rem 0 0; padding: 0; columns: 2; }
.doc .toc li.sub { padding-left: 1rem; font-size: .9rem; }
.doc .toc a { color: var(--accent); text-decoration: none; }
.doc svg.diagram { width: 100%; height: auto; border: 1px solid #e1e3ea; border-radius: 8px; background: #fcfcfd; margin: .4rem 0; }
.doc .cap { color: #667; font-size: .85rem; margin-top: 0; }
.doc #t-arch > p,
.doc #t-arch > svg.diagram,
.doc #t-arch > .cap,
.doc #t-arch > h4,
.doc #t-arch > ul,
.doc #t-stack > table,
.doc #t-stack > h4,
.doc #t-flow > h4,
.doc #t-flow > svg.diagram,
.doc #t-flow > .cap,
.doc #t-flow > ul { display: none; }
.doc .current-doc-block { background: #f8fafc; border: 1px solid #dde3ee; border-radius: 8px; padding: 1rem; margin: .7rem 0; }
.doc .current-doc-block svg.diagram { margin-top: .8rem; }
@media print { .doc { box-shadow: none; padding: 0; max-width: none; } .doc h2 { break-after: avoid; } .doc svg, .doc table { break-inside: avoid; } }
`;

@Component({
  selector: 'app-docs',
  templateUrl: './docs.html',
  styles: [DOC_CSS],
  encapsulation: ViewEncapsulation.None,
})
export class Docs {
  content = viewChild.required<ElementRef<HTMLElement>>('content');

  /** Smooth in-page links (plain "#" links would reload the route). */
  jump(e: Event) {
    const a = (e.target as HTMLElement).closest('a');
    const id = a?.getAttribute('href')?.replace('#', '');
    if (!a || !id) return;
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Saves the documentation as one self-contained HTML file (opens in any browser, prints to PDF). */
  download() {
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#c8102e';
    const html =
      `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<title>Post Office Portal - Documentation</title><style>:root{--accent:${accent}}body{margin:0;padding:1.5rem;background:#f4f5f8}${DOC_CSS}</style></head>` +
      `<body><div class="doc">${this.content().nativeElement.innerHTML}</div></body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'post-office-documentation.html';
    a.click();
    URL.revokeObjectURL(url);
  }

  print() { window.print(); }
}
