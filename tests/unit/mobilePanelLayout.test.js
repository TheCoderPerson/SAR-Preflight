// The phone data panel must be one scroller: a long advisory list once left the
// tab area 0 px tall with the collapse button off screen and nothing to scroll.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../../sar-preflight.html'), 'utf8').replace(/\r\n/g, '\n');
const js = fs.readFileSync(path.join(__dirname, '../../sar-preflight.js'), 'utf8').replace(/\r\n/g, '\n');
const rule = (src, sel) => { const i = src.indexOf(sel + ' {'); return i < 0 ? '' : src.slice(i, src.indexOf('}', i)); };
const phone = html.slice(html.indexOf('@media (max-width: 900px)'));

describe('data panel scrolling', () => {
  it('the panel itself scrolls and its parts never shrink to nothing', () => {
    expect(rule(html, '\n.side-panel')).toMatch(/overflow-y:\s*auto/);
    expect(html).toMatch(/\.side-panel > \* \{ flex-shrink: 0; \}/);
  });
  it('on phones the tab content has no scroller of its own and the tab row sticks', () => {
    expect(rule(phone, '.side-panel > .tab-content')).toMatch(/overflow:\s*visible/);
    expect(rule(phone, '.side-panel > .tab-nav-wrapper')).toMatch(/position:\s*sticky/);
  });
  it('opening a tab never scrolls the panel through scrollIntoView', () => {
    const i = js.indexOf('function switchTab(');
    expect(js.slice(i, js.indexOf('\nfunction ', i + 10))).not.toMatch(/\.scrollIntoView\(/);
  });
  it('the status strip and the time label are in the page', () => {
    ['statusStrip', 'ssBadge', 'ssSources', 'ssTime', 'assessTime', 'tbNow'].forEach(id => expect(html).toContain(`id="${id}"`));
  });
});
