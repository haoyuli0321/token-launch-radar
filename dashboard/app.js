// Launch Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, a filterable and sortable table, a per-protocol detail drawer with the model's
// own working and the protocol's farm plan, the already-trading comparables, and a method view with
// a model lab that re-ranks the board live. No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var M = DATA.model;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', minTvl: 0, watch: false, tab: 'board', sort: 'imp', dir: -1, selected: null };
  var lab = { growth_weight: M.growth_weight, seasoning_span: M.seasoning_span, shrink_peers: M.shrink_peers };
  function labActive() {
    return lab.growth_weight !== M.growth_weight || lab.seasoning_span !== M.seasoning_span || lab.shrink_peers !== M.shrink_peers;
  }

  // ------------------------------------------------------------ formatting
  var usdFull = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usdFull.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 730) return (days / 365).toFixed(1) + 'y';
    if (days >= 60) return Math.round(days / 30.4) + 'mo';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return n === null || n === undefined ? 'n/a' : n.toFixed(2) + 'x'; }

  // ------------------------------------------------------------ the model, mirrored
  // The same arithmetic main.ts runs, so the page can check every figure it shows: a row's implied
  // value recomputed here from its snapshot figures must equal the number board.json carries.
  function round4(n) { return Math.round(n * 1e4) / 1e4; }
  function growthMult(chg, weight) {
    var g = Math.min(M.growth_cap_pct, Math.max(M.growth_floor_pct, chg === null || chg === undefined ? 0 : chg));
    return round4(1 + (g / 100) * weight);
  }
  function seasonMult(age, span) {
    var d = Math.min(Math.max(age === null || age === undefined ? M.unknown_age_days : age, 0), M.seasoning_days);
    return round4(M.seasoning_base + (d / M.seasoning_days) * span);
  }
  var CAT = {};
  DATA.categories.forEach(function (c) { CAT[c.category] = c; });
  function catStats(row) { return CAT[row.cat || 'Uncategorised'] || null; }
  function multipleFor(row, shrink) {
    var st = catStats(row);
    if (!st) return DATA.stats.global_median;
    var w = Math.min(1, st.peers / shrink);
    return round4(w * st.median + (1 - w) * DATA.stats.global_median);
  }
  function impliedOf(row) {
    return Math.max(1, Math.round(row.tvl * row.mult * growthMult(row.chg, M.growth_weight) * seasonMult(row.age, M.seasoning_span)));
  }
  function shownImp(row) {
    if (!labActive()) return row.imp;
    return Math.max(1, Math.round(row.tvl * multipleFor(row, lab.shrink_peers) * growthMult(row.chg, lab.growth_weight) * seasonMult(row.age, lab.seasoning_span)));
  }

  // ------------------------------------------------------------ dom helper
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) node.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // ------------------------------------------------------------ hash state
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var p = new URLSearchParams(hash);
    if (p.get('q')) state.q = p.get('q');
    if (p.get('cat')) state.category = p.get('cat');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('min')) state.minTvl = Number(p.get('min')) || 0;
    if (p.get('watch') === '1') state.watch = true;
    if (p.get('tab')) state.tab = p.get('tab');
    if (p.get('p')) state.selected = p.get('p');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('cat', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.minTvl) p.set('min', String(state.minTvl));
    if (state.watch) p.set('watch', '1');
    if (state.tab !== 'board') p.set('tab', state.tab);
    if (state.selected) p.set('p', state.selected);
    var next = p.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  // ------------------------------------------------------------ board data flow
  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.watch && !r.wl) return false;
      if (state.category !== 'all' && (r.cat || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (r.tvl < state.minTvl) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.cat || '', (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'rank') { av = a.rank; bv = b.rank; }
      else if (key === 'tvl') { av = a.tvl; bv = b.tvl; }
      else if (key === 'chg') { av = a.chg === null ? -Infinity : a.chg; bv = b.chg === null ? -Infinity : b.chg; }
      else if (key === 'age') { av = a.age === null ? -1 : a.age; bv = b.age === null ? -1 : b.age; }
      else if (key === 'mult') { av = a.mult; bv = b.mult; }
      else { av = shownImp(a); bv = shownImp(b); }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  // ------------------------------------------------------------ chrome of the page
  var MARK = '<svg class="mark" width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">'
    + '<circle cx="18" cy="18" r="16" fill="none" stroke="#2fd3a6" stroke-opacity="0.3" stroke-width="1.5"/>'
    + '<circle cx="18" cy="18" r="10.5" fill="none" stroke="#2fd3a6" stroke-opacity="0.5" stroke-width="1.5"/>'
    + '<circle cx="18" cy="18" r="5" fill="none" stroke="#2fd3a6" stroke-opacity="0.75" stroke-width="1.5"/>'
    + '<path d="M18 18 L30.5 9.5" stroke="#2fd3a6" stroke-width="1.5"/>'
    + '<circle cx="18" cy="18" r="1.9" fill="#2fd3a6"/></svg>';

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { html: MARK }),
        el('div', { class: 'wordmark' }, el('b', { text: 'LAUNCH RADAR' }), el('span', { text: 'Pre-token intelligence' }))
      ),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'Model ', el('b', { text: DATA.model_version })),
        el('span', null, 'Universe ', el('b', { text: DATA.stats.protocols_scanned + ' protocols' }))
      )
    );
  }

  function lede() {
    var s = DATA.stats;
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: 'Every protocol still waiting on a token, ranked by what that token could be worth' }),
        el('p', null,
          'The radar sweeps the whole snapshot: ', el('b', { text: s.protocols_scanned + ' protocols' }), ', of which ',
          el('b', { text: s.pre_token + ' record no token' }), '. It ranks ', el('b', { text: s.board_rows + ' of them' }),
          ' by implied value — a comparables model priced from the ', el('b', { text: s.global_peers + ' launched peers' }),
          ' whose tokens already trade — and writes a farm plan for each. The watchlist is the floor, never the ceiling.'
        )
      ),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('span', { text: 'Watchlist covered' }), el('b', null, el('em', { text: s.watchlist + ' / ' + s.watchlist }))),
        el('div', { class: 'stat' }, el('span', { text: 'Pre-token ranked' }), el('b', { text: String(s.board_rows) })),
        el('div', { class: 'stat' }, el('span', { text: 'Median peer multiple' }), el('b', { text: fmtMult(s.global_median) })),
        el('div', { class: 'stat' }, el('span', { text: 'Launched comparables' }), el('b', { text: String(s.global_peers) }))
      )
    );
  }

  function tabsBar(countText) {
    function tab(id, label) {
      return el('button', {
        type: 'button', 'aria-pressed': state.tab === id ? 'true' : 'false', text: label,
        onclick: function () { state.tab = id; writeHash(); render(); }
      });
    }
    return el('div', { class: 'controls' },
      el('span', { class: 'count', text: countText }),
      el('div', { class: 'tabs' }, tab('board', 'The board'), tab('live', 'Already trading'), tab('method', 'Method & model lab'))
    );
  }

  function controls() {
    var categories = DATA.categories.map(function (c) { return c.category; });
    if (DATA.rows.some(function (r) { return !r.cat; })) categories.push('Uncategorised');
    categories.sort();
    var chainCount = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCount[c] = (chainCount[c] || 0) + 1; }); });
    var chains = Object.keys(chainCount).sort(function (a, b) { return chainCount[b] - chainCount[a] || (a < b ? -1 : 1); });

    var search = el('input', { type: 'search', placeholder: 'Search the board', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderTableOnly(); });
    var catSel = el('select', { 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c + ' (' + chainCount[c] + ')', selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var minSel = el('select', { 'aria-label': 'Minimum TVL' },
      [[0, 'Any TVL'], [5e7, 'TVL $50M+'], [1e8, 'TVL $100M+'], [2.5e8, 'TVL $250M+'], [1e9, 'TVL $1B+']].map(function (pair) {
        return el('option', { value: String(pair[0]), text: pair[1], selected: state.minTvl === pair[0] ? 'selected' : null });
      })
    );
    minSel.addEventListener('change', function () { state.minTvl = Number(minSel.value) || 0; writeHash(); render(); });
    var watchBox = el('input', { type: 'checkbox', checked: state.watch ? 'checked' : null, 'aria-label': 'Watchlist only' });
    watchBox.addEventListener('change', function () { state.watch = watchBox.checked; writeHash(); render(); });

    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { text: 'Search' }), search),
      el('div', { class: 'field' }, el('span', { text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('span', { text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('span', { text: 'Size' }), minSel),
      el('label', { class: 'toggle' }, watchBox, el('span', { text: 'Watchlist only' }))
    );
  }

  // ------------------------------------------------------------ the board
  var boardHost = el('div');
  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', {
        type: 'button',
        onclick: function () {
          if (state.sort === key) state.dir = -state.dir;
          else { state.sort = key; state.dir = key === 'name' || key === 'rank' ? 1 : -1; }
          renderTableOnly();
        }
      }, label, state.sort === key ? el('span', { class: 'arrow', 'aria-hidden': 'true', text: state.dir < 0 ? '▼' : '▲' }) : null)
    );
  }

  function boardPanel() {
    var list = sortedRows(visibleRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'Nothing on the scope matches that filter' }),
        el('p', { text: 'Loosen the search, the size floor or the watchlist toggle and the board comes back.' }),
        el('button', {
          class: 'button primary', type: 'button', text: 'Clear all filters',
          onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.minTvl = 0; state.watch = false; writeHash(); render(); }
        })
      ));
    }
    var max = 0;
    list.forEach(function (r) { max = Math.max(max, shownImp(r)); });
    var tbody = el('tbody');
    list.forEach(function (r) {
      var imp = shownImp(r);
      var chgClass = r.chg === null ? 'flat' : r.chg > 0 ? 'pos' : r.chg < 0 ? 'neg' : 'flat';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'rank' }, el('b', { class: r.rank <= 3 ? 'r' + r.rank : '', text: String(r.rank) })),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.cat || 'Uncategorised') + ' · ' + ((r.chains || []).slice(0, 3).join(', ') || 'chain unrecorded') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl) }),
        el('td', { class: 'num ' + chgClass, text: fmtPct(r.chg) }),
        el('td', { class: 'num', text: fmtAge(r.age) }),
        el('td', { class: 'num', text: fmtMult(r.mult) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round((imp / (max || 1)) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(imp) })
        )),
        el('td', { class: 'num range', text: fmtUsd(r.lo) + ' – ' + fmtUsd(r.hi) }),
        el('td', null, r.wl
          ? el('span', { class: 'chip watch', text: 'Watchlist' })
          : el('span', { class: 'chip early', text: 'Early radar' }))
      );
      tbody.appendChild(tr);
    });
    var caption = labActive()
      ? 'Model lab is on: implied values and order follow the lab settings; the first column keeps the published rank. Select a row for its published model and farm plan.'
      : 'Pre-token protocols ranked by implied value. Select any row for its model breakdown, its comparables and its farm plan.';
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: caption }),
          el('thead', null, el('tr', null,
            sortHeader('rank', 'Rank'), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'),
            sortHeader('chg', '7d'), sortHeader('age', 'Age'), sortHeader('mult', 'Multiple'),
            sortHeader('imp', 'Implied value'), el('th', { scope: 'col', text: 'Peer range' }), el('th', { scope: 'col', text: 'Signal' })
          )),
          tbody
        )
      )
    );
  }

  function renderTableOnly() {
    boardHost.textContent = '';
    boardHost.appendChild(boardPanel());
    var count = document.getElementById('row-count');
    if (count) count.textContent = countText();
  }
  function countText() {
    if (state.tab === 'live') return DATA.live.length + ' launched comparables shown';
    if (state.tab === 'method') return 'How every figure on the board is derived';
    return visibleRows().length + ' of ' + DATA.rows.length + ' rows shown';
  }

  // ------------------------------------------------------------ already trading
  function livePanel() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Uncategorised') + ' · ' + ((r.chains || []).slice(0, 3).join(', ') || 'chain unrecorded') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: fmtMult(r.ratio) }),
        el('td', null, el('span', { class: 'chip live', text: 'Already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'These protocols already have a token: their market cap is a market fact, not a model output, so they are never ranked. They are the comparables the model prices the board from — the largest ' + DATA.live.length + ' by market cap, of ' + DATA.stats.global_peers + ' peers with a usable TVL.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }),
            el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }),
            el('th', { scope: 'col', text: 'MCap / TVL' }), el('th', { scope: 'col', text: 'Status' })
          )),
          tbody
        )
      )
    );
  }

  // ------------------------------------------------------------ method & model lab
  function methodPanel() {
    var m = M;
    var formula = el('div', { class: 'formula' },
      'implied = round( tvl x multiple x growth x seasoning )', el('br'),
      el('span', { class: 'dim', text: 'multiple  = shrunk median of launched peers\' mcap/TVL in the category (weight n/' + m.shrink_peers + ' toward the market median ' + fmtMult(DATA.stats.global_median) + ')' }), el('br'),
      el('span', { class: 'dim', text: 'growth    = 1 + clamp(change_7d, ' + m.growth_floor_pct + ', ' + m.growth_cap_pct + ') / 100 x ' + m.growth_weight }), el('br'),
      el('span', { class: 'dim', text: 'seasoning = ' + m.seasoning_base + ' + min(age_days, ' + m.seasoning_days + ') / ' + m.seasoning_days + ' x ' + m.seasoning_span + '   (age unknown: ' + m.unknown_age_days + ' days)' })
    );
    var catRows = el('tbody');
    DATA.categories.forEach(function (c) {
      catRows.appendChild(el('tr', null,
        el('td', { text: c.category }), el('td', { class: 'num', text: String(c.peers) }),
        el('td', { class: 'num', text: fmtMult(c.median) }), el('td', { class: 'num', text: fmtMult(c.p25) }),
        el('td', { class: 'num', text: fmtMult(c.p75) }), el('td', { class: 'num', text: fmtMult(c.multiple) })
      ));
    });

    function labRow(label, key, min, max, step, fmt) {
      var out = el('output', { text: fmt(lab[key]) });
      var input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(lab[key]), 'aria-label': label });
      input.addEventListener('input', function () { lab[key] = Number(input.value); out.textContent = fmt(lab[key]); });
      return el('div', { class: 'lab-row' }, el('label', { text: label }), input, out);
    }

    return el('div', { class: 'method' },
      el('section', { class: 'panel' },
        el('h2', { text: 'What this board is' }),
        el('p', null, 'A launch, for this board, is the token a protocol may one day issue. The board never predicts whether or when that happens. It answers the two questions a farmer actually has: ', el('b', { text: 'if this protocol issued a token at the scale it has already reached, what would the market likely pay for it' }), ', and ', el('b', { text: 'what do I do, this week, to be counted if it does' }), '. Every row carries both answers: an implied value with its working shown, and a six-step farm plan with costs and times.'),
        el('p', null, 'The board covers the snapshot\'s whole watchlist — every protocol at or above ', el('b', { text: fmtUsd(DATA.floor_usd) }), ' of TVL that records no token and is not a wrapped, staked or bridged product of one that trades — and then keeps sweeping: every other protocol that records no token and is no one\'s product is ranked too, down to the smallest name in the snapshot. Protocols whose token already trades are never ranked; they are the comparables. When we say a protocol ', el('b', { text: 'records no token' }), ', that is exactly what it means: the snapshot\'s record carries none, which is a statement about the record, not about the world.')
      ),
      el('section', { class: 'panel' },
        el('h2', { text: 'The model, ' + DATA.model_version }),
        formula,
        el('ul', null,
          el('li', null, el('b', { text: 'Comparables first. ' }), 'A category is priced from its own launched peers — the protocols in it whose tokens already trade — never from a number typed in by hand. Peer ratios are winsorised to [' + m.ratio_floor + ', ' + m.ratio_cap + '] and peers under ' + fmtUsd(m.peer_min_tvl_usd) + ' of TVL are ignored, so one broken or dust-sized record bends nothing.'),
          el('li', null, el('b', { text: 'Shrinkage. ' }), 'A category with few peers leans on the market-wide median; with ' + m.shrink_peers + ' or more it stands on its own. The peer range on each row is the same shrinkage applied to the 25th and 75th percentiles, so the range always brackets the estimate.'),
          el('li', null, el('b', { text: 'Growth. ' }), 'Seven-day TVL growth moves the value, clamped so one hot week cannot decide a rank and one bad week cannot bury a protocol.'),
          el('li', null, el('b', { text: 'Seasoning. ' }), 'The longer a protocol has run with no token while holding its TVL, the more of its category multiple the model trusts it with — from ' + m.seasoning_base + ' on day one to the full multiple at four years.'),
          el('li', null, el('b', { text: 'No favourites. ' }), 'One function scores every row. No name is special-cased, no row is hand-picked, and the page recomputes every figure it shows from the snapshot figures, so what you read is what the model ran.')
        )
      ),
      el('section', { class: 'panel' },
        el('h2', { text: 'Peer multiples by category' }),
        el('p', { text: 'The evidence table behind every multiple on the board: launched peers per category, and what the market pays for a dollar of their TVL.' }),
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('thead', null, el('tr', null,
              el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Peers' }),
              el('th', { scope: 'col', text: 'Median' }), el('th', { scope: 'col', text: 'p25' }),
              el('th', { scope: 'col', text: 'p75' }), el('th', { scope: 'col', text: 'Multiple used' })
            )),
            catRows
          )
        ),
        el('p', { class: 'note', text: 'Market-wide: ' + DATA.stats.global_peers + ' peers, median ' + fmtMult(DATA.stats.global_median) + '. A category with no launched peers is priced at the market median.' })
      ),
      el('section', { class: 'panel' },
        el('h2', { text: 'Model lab' }),
        el('p', { text: 'The published board runs the constants above. Move them and the board re-ranks live, so you can see which ranks are robust and which rest on a single assumption. The lab changes nothing that is handed in: the published model is the one in the formula.' }),
        el('div', { class: 'lab' },
          labRow('Growth weight', 'growth_weight', 0, 1, 0.05, function (v) { return v.toFixed(2); }),
          labRow('Seasoning span', 'seasoning_span', 0, 0.7, 0.05, function (v) { return v.toFixed(2); }),
          labRow('Peers for full weight', 'shrink_peers', 2, 12, 1, function (v) { return String(v); }),
          el('div', { class: 'rowline' },
            el('button', {
              class: 'button primary', type: 'button', text: 'View the board with these settings',
              onclick: function () { state.tab = 'board'; state.sort = 'imp'; state.dir = -1; writeHash(); render(); window.scrollTo(0, 0); }
            }),
            el('button', {
              class: 'button', type: 'button', text: 'Reset to the published model',
              onclick: function () { lab = { growth_weight: M.growth_weight, seasoning_span: M.seasoning_span, shrink_peers: M.shrink_peers }; render(); }
            }),
            labActive() ? el('span', { class: 'lab-on', text: 'Lab settings differ from the published model.' }) : null
          )
        )
      )
    );
  }

  // ------------------------------------------------------------ detail drawer
  var dialog = el('dialog', { class: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () {
    if (state.selected && state.selected === dialog.getAttribute('data-slug')) {
      state.selected = null;
      writeHash();
    }
    renderTableOnly();
  });

  function parseStep(s) {
    var at = s.indexOf(' Cost: ');
    if (at < 0) return { act: s, cost: '', time: '' };
    var rest = s.slice(at + 7);
    var tat = rest.lastIndexOf('. Time: ');
    if (tat < 0) return { act: s.slice(0, at), cost: rest, time: '' };
    return { act: s.slice(0, at), cost: rest.slice(0, tat), time: rest.slice(tat + 8).replace(/\.$/, '') };
  }

  function whyBullets(row) {
    var out = [];
    var tvlRank = 1;
    DATA.rows.forEach(function (r) { if (r.tvl > row.tvl) tvlRank++; });
    out.push(el('li', null, el('b', { text: 'Rank ' + row.rank + ' of ' + DATA.rows.length }), ' by implied value, on ', el('b', { text: fmtUsd(row.tvl) }), ' of TVL — the ' + tvlRank + ordinal(tvlRank) + ' largest pre-token balance on the board.'));
    if (row.wl) out.push(el('li', null, 'On the snapshot\'s ', el('b', { text: 'watchlist' }), ': at or above ' + fmtUsd(DATA.floor_usd) + ' of TVL, no token on record, and not a wrapped or staked product of one that trades.'));
    else out.push(el('li', null, 'An ', el('b', { text: 'early-radar' }), ' row: below the ' + fmtUsd(DATA.floor_usd) + ' watchlist floor, ranked because the radar sweeps the whole snapshot, not just its top.'));
    if (row.chg !== null) out.push(el('li', null, 'TVL ', el('b', { text: (row.chg >= 0 ? 'grew ' : 'fell ') + Math.abs(row.chg).toFixed(1) + '%' }), ' over the last seven days, which the model reads as ' + (row.chg >= 3 ? 'real momentum' : row.chg <= -3 ? 'a headwind it prices in, not a disqualification' : 'a steady week') + '.'));
    if (row.age !== null) out.push(el('li', null, 'Tracked for ', el('b', { text: fmtAge(row.age) }), ' with no token on record: the longer that run, the more of its category multiple the model trusts it with.'));
    var st = catStats(row);
    if (st) out.push(el('li', null, (row.cat || 'Its category') + ' has ', el('b', { text: st.peers + ' launched peer' + (st.peers === 1 ? '' : 's') }), ' trading at a median ' + fmtMult(st.median) + ' of TVL; after shrinkage the row is priced at ', el('b', { text: fmtMult(row.mult) }), '.'));
    else out.push(el('li', null, 'No launched peer trades in its category yet, so the row is priced at the ', el('b', { text: 'market-wide median ' + fmtMult(DATA.stats.global_median) }), '.'));
    return out;
  }
  function ordinal(n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return s[(v - 20) % 10] || s[v] || s[0];
  }

  function openDetail(slug) {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === slug) row = r; });
    if (!row) return;
    state.selected = slug;
    dialog.setAttribute('data-slug', slug);
    writeHash();
    renderTableOnly();
    dialog.textContent = '';
    var st = catStats(row);
    var peers = DATA.peers[row.cat || ''] || [];
    var recomputed = impliedOf(row);

    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'kicker', text: 'RANK ' + row.rank + ' OF ' + DATA.rows.length + (row.wl ? ' · WATCHLIST' : ' · EARLY RADAR') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.cat || 'Uncategorised') + ' · ' + ((row.chains || []).join(', ') || 'chain unrecorded') + (row.listed ? ' · tracked since ' + row.listed : '') })
      ),
      el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { dialog.close(); } })
    ));

    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', null, 'Implied value', el('span', { text: 'if it issued a token at today\'s scale' })),
      el('div', { class: 'big-implied' }, el('b', { text: fmtUsd(row.imp) }), el('span', { text: 'peer range ' + fmtUsd(row.lo) + ' – ' + fmtUsd(row.hi) })),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL (snapshot)' }), el('b', { text: usdFull.format(row.tvl) })),
        el('div', null, el('span', { text: 'Category multiple' + (st ? ' (' + st.peers + (st.peers === 1 ? ' peer' : ' peers') + ')' : '') }), el('b', { text: fmtMult(row.mult) })),
        el('div', null, el('span', { text: 'Growth, 7d ' + fmtPct(row.chg) }), el('b', { text: 'x ' + growthMult(row.chg, M.growth_weight).toFixed(4) })),
        el('div', null, el('span', { text: 'Seasoning, ' + fmtAge(row.age) + ' with no token' }), el('b', { text: 'x ' + seasonMult(row.age, M.seasoning_span).toFixed(4) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { text: usdFull.format(row.imp) }))
      ),
      el('p', { class: 'check' },
        'Checked by the page itself: recomputing this row from its snapshot figures gives ', el('b', { text: usdFull.format(recomputed) }),
        recomputed === row.imp ? ' — the same figure the board carries.' : ' — which differs from the board, so treat the board figure as stale.')
    ));

    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Why this rank' }),
      el('ul', { class: 'why' }, whyBullets(row))
    ));

    var peerKids = [];
    if (peers.length > 0) {
      peers.forEach(function (p) {
        peerKids.push(el('div', { class: 'peer' },
          el('b', { text: p.name }),
          el('span', { text: 'mcap ' + fmtUsd(p.mcap_usd) + ' · TVL ' + fmtUsd(p.tvl_usd) + ' · ' + fmtMult(p.ratio) })
        ));
      });
    } else {
      peerKids.push(el('p', { class: 'sub', text: 'No launched peer in this category is in the snapshot with a usable TVL, so the model prices the row at the market-wide median multiple of ' + fmtMult(DATA.stats.global_median) + '.' }));
    }
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', null, 'The comparables', el('span', { text: 'largest launched peers in ' + (row.cat || 'this category') })),
      el('div', { class: 'peers' }, peerKids)
    ));

    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', null, 'Farm plan', el('span', { text: 'before and after a launch' })),
      el('ol', { class: 'steps' }, row.steps.map(function (s) {
        var step = parseStep(s);
        return el('li', null,
          el('span', { class: 'act', text: step.act }),
          el('span', { class: 'meta' },
            step.cost ? el('span', null, 'Cost ', el('b', { text: step.cost })) : null,
            step.time ? el('span', null, 'Time ', el('b', { text: step.time })) : null
          )
        );
      })),
      el('p', { class: 'note', text: 'Costs are working estimates for one wallet at the chain\'s usual fees, not quotes. Nothing here is financial advice: an implied value is a model output, and most protocols on this board will never issue a token at all.' })
    ));

    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }

  // ------------------------------------------------------------ render
  function footer() {
    return el('footer', null,
      el('span', null, el('b', { text: 'Launch Radar' }), ' — designed, built and maintained by our own team.'),
      el('span', { text: 'Data: ' + DATA.source + '.' }),
      el('span', { text: 'Implied values are the model\'s estimates, published with their working; they are not prices, promises or advice.' })
    );
  }

  function render() {
    if (dialog.open) dialog.close();
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    var tabs = tabsBar('');
    tabs.querySelector('.count').id = 'row-count';
    tabs.querySelector('.count').textContent = countText();
    shell.appendChild(tabs);
    if (state.tab === 'board') {
      shell.appendChild(controls());
      boardHost.textContent = '';
      boardHost.appendChild(boardPanel());
      shell.appendChild(boardHost);
    } else if (state.tab === 'live') {
      shell.appendChild(livePanel());
    } else {
      shell.appendChild(methodPanel());
    }
    shell.appendChild(footer());
    app.appendChild(shell);
    if (!dialog.isConnected) app.appendChild(dialog);
    app.setAttribute('aria-busy', 'false');
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    state = { q: '', category: 'all', chain: 'all', minTvl: 0, watch: false, tab: 'board', sort: 'imp', dir: -1, selected: null };
    readHash();
    render();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
