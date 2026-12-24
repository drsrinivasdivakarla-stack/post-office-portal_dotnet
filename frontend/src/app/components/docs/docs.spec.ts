import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Docs } from './docs';

describe('Docs', () => {
  it('renders the guide, the technical section and diagrams, and can be downloaded', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const f = TestBed.createComponent(Docs);
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('9. Technical documentation');
    expect(el.querySelectorAll('svg.diagram').length).toBe(5);

    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => { blob = b as Blob; return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    f.componentInstance.download();
    const text = await blob!.text();
    expect(text).toContain('<!DOCTYPE html>');
    expect(text).toContain('Architecture');
    expect(text).toContain('<style>');
  });
});
