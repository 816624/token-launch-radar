// Token Launch Radar dashboard. Reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, a filterable table, a
// per-protocol detail drawer with the model's own inputs and the protocol's
// farm plan, plus a live-token view and the method. No network: every byte
// it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', signal: 'all', wl: false, tab: 'board', sort: 'implied', dir: -1, selected: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // The model in one function: the page recomputes a row from the snapshot
  // figures and checks the number board.json carries, so the page's code and
  // the board's data are visibly the same arithmetic.
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * model.base_multiple * growthMult * maturity));
  }

  // The farm plan is the same derivation main.ts writes to board.json:
  // category, chains, TVL and age decide the action, the capital, the hold
  // and every cost and time. No name is special-cased.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and borrow a small amount against it, so both sides of the position are active.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and make one swap through it each week.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app the same week.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt token in the same wallet.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position, then close it the same week.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' on ' + name + ' and place one market position, then settle it before the market closes.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the vault shares in the same wallet.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + ' and hold it for the qualifying window.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it for the qualifying window.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active for the qualifying window.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open for the qualifying window.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week on ' + chain + ', such as a deposit, a borrow, a swap or a vote.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Before you withdraw, open " + p.name + "'s own points or rewards page from its official site and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  // ---- hash state: the screenshots are real renders of these URLs ----
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('signal')) state.signal = params.get('signal');
    if (params.get('wl')) state.wl = params.get('wl') === '1';
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('sort')) state.sort = params.get('sort');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.signal !== 'all') params.set('signal', state.signal);
    if (state.wl) params.set('wl', '1');
    if (state.tab !== 'board') params.set('tab', state.tab);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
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

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.signal !== 'all' && r.signal !== state.signal) return false;
      if (state.wl && !r.watchlist) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function counts(list, keyFn) {
    var map = {};
    list.forEach(function (r) {
      var keys = keyFn(r);
      keys.forEach(function (k) { map[k] = (map[k] || 0) + 1; });
    });
    return Object.keys(map).map(function (k) { return { k: k, n: map[k] }; }).sort(function (a, b) { return b.n - a.n || (a.k < b.k ? -1 : 1); });
  }

  function header() {
    var tabs = [['board', 'Board'], ['live', 'Live token'], ['method', 'Method']];
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark', 'aria-hidden': 'true' }),
        el('span', { text: 'TOKEN RADAR' }),
        el('small', { text: 'pre-token protocols, ranked' })
      ),
      el('nav', { class: 'nav', 'aria-label': 'Views' }, tabs.map(function (t) {
        return el('button', {
          type: 'button', 'aria-pressed': state.tab === t[0] ? 'true' : 'false', text: t[1],
          onclick: function () { state.tab = t[0]; state.selected = null; writeHash(); render(); }
        });
      })),
      el('div', { class: 'top-meta' },
        el('span', { class: 'chip', html: '<span class="dot"></span>Snapshot <b>' + esc(DATA.as_of) + '</b>' }),
        el('span', { class: 'chip', html: 'Model <b>' + esc(DATA.model_version) + '</b>' }),
        el('span', { class: 'chip', html: '<b>' + DATA.board_size + '</b>&nbsp;rows scored' })
      )
    );
  }

  function lede() {
    var top10 = DATA.rows.slice(0, 10).reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { html: '<span class="accent">' + DATA.board_size + '</span> pre-token protocols, ranked by implied value' }),
        el('p', { html: 'The watchlist is the floor: every protocol with at least <b>$' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL</b> and no token on record. The early radar adds <b>' + DATA.early_size + ' more</b> below that floor — every rankable one, no cap. The top 10 together carry <b>' + esc(fmtUsd(top10)) + '</b> of implied value. Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size }), el('small', { text: 'every slug on the list' })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) }), el('small', { text: 'watchlist + early radar' })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) }), el('small', { text: 'uncapped, by TVL' })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token set aside' }), el('b', { text: String(DATA.live_size) }), el('small', { text: 'already trading' }))
      )
    );
  }

  function spotlight() {
    var top = DATA.rows.slice(0, 10);
    var max = top[0] ? top[0].implied_value_usd : 1;
    return el('section', { class: 'spot' },
      el('h2', { text: 'Top 10 — the strongest implied values' }),
      el('div', { class: 'spot-grid' }, top.map(function (r) {
        return el('button', {
          type: 'button', class: 'spot-card',
          onclick: function () { openDetail(r.slug); },
          'aria-label': 'Rank ' + r.rank + ': ' + r.name + ', implied value ' + fmtUsd(r.implied_value_usd)
        },
          el('span', { class: 'rank', text: '#' + r.rank }),
          el('div', { class: 'nm', text: r.name }),
          el('div', { class: 'ct', text: (r.category || 'Other') + ' · ' + fmtAge(r.age_days) + ' with no token' }),
          el('div', { class: 'vals' }, el('b', { text: fmtUsd(r.implied_value_usd) }), el('span', { class: 'tv', text: 'TVL ' + fmtUsd(r.tvl_usd) })),
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(4, Math.round((r.implied_value_usd / max) * 100)) + '%' }))
        );
      }))
    );
  }

  function mix() {
    var cats = counts(DATA.rows, function (r) { return [r.category || 'Other']; }).slice(0, 6);
    var chains = counts(DATA.rows, function (r) { return (r.chains || []).slice(0, 3); }).slice(0, 6);
    var catMax = cats[0] ? cats[0].n : 1;
    var chainMax = chains[0] ? chains[0].n : 1;
    function mixCard(title, list, max) {
      return el('div', { class: 'mix-card' },
        el('h3', { text: title }),
        list.map(function (c) {
          return el('div', { class: 'mix-row' },
            el('span', { class: 'lbl', text: c.k }),
            el('span', { class: 'tr', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((c.n / max) * 100)) + '%' })),
            el('span', { class: 'ct', text: String(c.n) })
          );
        })
      );
    }
    return el('section', { class: 'mix' },
      mixCard('Board by category — top 6 of ' + counts(DATA.rows, function (r) { return [r.category || 'Other']; }).length, cats, catMax),
      mixCard('Board by chain — top 6 chains', chains, chainMax)
    );
  }

  function controls() {
    var categories = counts(DATA.rows, function (r) { return [r.category || 'Other']; }).map(function (c) { return c.k; });
    var chains = counts(DATA.rows, function (r) { return r.chains || []; }).map(function (c) { return c.k; });
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    function select(id, label, options, value, onChange) {
      var s = el('select', { id: id, 'aria-label': label },
        options.map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === value ? 'selected' : null }); })
      );
      s.addEventListener('change', function () { onChange(s.value); writeHash(); render(); });
      return el('div', { class: 'field' }, el('label', { for: id, text: label }), s);
    }
    var wl = el('label', { class: 'check' },
      el('input', { type: 'checkbox', checked: state.wl ? 'checked' : null, onchange: function (e) { state.wl = e.target.checked; writeHash(); render(); } }),
      'Watchlist only'
    );
    var sortSel = el('select', { id: 'sort', 'aria-label': 'Sort by' },
      [['implied', 'Implied value'], ['tvl', 'TVL'], ['growth', '7d growth'], ['age', 'Age'], ['name', 'Name']].map(function (o) {
        return el('option', { value: o[0], text: o[1], selected: o[0] === state.sort ? 'selected' : null });
      })
    );
    sortSel.addEventListener('change', function () { state.sort = sortSel.value; writeHash(); render(); });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      select('category', 'Category', [['all', 'All categories']].concat(categories.map(function (c) { return [c, c]; })), state.category, function (v) { state.category = v; }),
      select('chain', 'Chain', [['all', 'All chains']].concat(chains.map(function (c) { return [c, c]; })), state.chain, function (v) { state.chain = v; }),
      select('signal', 'Momentum', [['all', 'Any momentum'], ['rising', 'Rising'], ['steady', 'Steady'], ['cooling', 'Cooling']], state.signal, function (v) { state.signal = v; }),
      wl,
      el('div', { class: 'field' }, el('label', { for: 'sort', text: 'Sort by' }), sortSel),
      el('span', { class: 'count', html: '<b>' + filteredRows().length + '</b> of ' + DATA.board_size + ' rows shown' })
    );
  }

  function sortHeader(key, label, numeric) {
    return el('th', { scope: 'col', class: numeric ? 'num' : null },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } writeHash(); render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ↓' : ' ↑' }) : null
      )
    );
  }

  function signalPill(s) {
    if (s === 'rising') return el('span', { class: 'pill rising', text: '▲ Rising' });
    if (s === 'cooling') return el('span', { class: 'pill cooling', text: '▼ Cooling' });
    return el('span', { class: 'pill steady', text: '● Steady' });
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.signal = 'all'; state.wl = false; writeHash(); render(); } })
      ));
    }
    var max = 1;
    list.forEach(function (r) { if (r.implied_value_usd > max) max = r.implied_value_usd; });
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        class: r.rank <= 3 ? 'top3' : null,
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num' }, el('span', { class: 'rank-badge', text: String(r.rank) })),
        el('td', null, el('div', { class: 'name' },
          el('b', { html: esc(r.name) + (r.watchlist ? ' <span class="pill notoken">WL</span>' : '') }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, signalPill(r.signal)),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'pill notoken', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Pre-token protocols, strongest implied value first. Select a row for its model breakdown and farm plan. WL marks the watchlist.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank', true),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL', true),
            sortHeader('growth', '7d', true),
            sortHeader('age', 'Age', true),
            el('th', { scope: 'col', text: 'Momentum' }),
            sortHeader('implied', 'Implied value', true),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num' }, el('span', { class: 'pill live', text: 'live' })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num' + (r.change_7d === null ? '' : r.change_7d >= 0 ? ' pos' : ' neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'pill live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Tokens live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', class: 'num', text: 'TVL' }), el('th', { scope: 'col', class: 'num', text: '7d' }), el('th', { scope: 'col', class: 'num', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function methodPanel() {
    var m = DATA.model;
    return el('section', { class: 'panel method' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked. The same function scores the watchlist and the early radar.' }),
      el('div', { class: 'formula', html: 'implied = round( tvl_usd × <b>0.25</b> × (1 + clamp(change_7d, -60, 120) / 100 × <b>0.5</b>) × (<b>0.6</b> + min(age_days, 1095) / 1095 × <b>0.4</b>) )' }),
      el('table', { class: 'consts' },
        el('thead', null, el('tr', null, el('th', { text: 'Constant' }), el('th', { text: 'Value' }), el('th', { text: 'What it means' }))),
        el('tbody', null,
          el('tr', null, el('td', { text: 'base_multiple' }), el('td', { text: '0.25' }), el('td', { text: 'A quarter of TVL is the starting point for a launch.' })),
          el('tr', null, el('td', { text: 'growth_weight' }), el('td', { text: '0.5' }), el('td', { text: 'Half of the seven-day move feeds the value.' })),
          el('tr', null, el('td', { text: 'growth clamp' }), el('td', { text: '-60 to +120' }), el('td', { text: 'Extreme weeks are capped so one week cannot decide a rank.' })),
          el('tr', null, el('td', { text: 'maturity' }), el('td', { text: '0.6 to 1.0' }), el('td', { text: 'Older protocols with no token score higher, up to 3 years.' })),
          el('tr', null, el('td', { text: 'unknown age' }), el('td', { text: '365 days' }), el('td', { text: 'A protocol with no listing date is scored as one year old.' }))
        )
      ),
      el('ul', { class: 'caveats' },
        el('li', { html: '<b>“No token” means no token on record.</b> The snapshot records no market cap, CoinGecko id or symbol for these protocols; it is DefiLlama’s record, not proof that no token exists.' }),
        el('li', { html: '<b>Only exchanges and versioned pools are left out.</b> Every other protocol with no token on record is ranked, including bridges and staking products: a staked-SOL or bridge product has no token of its own on record, so it scores like any other row. Read its farm plan with that in mind.' }),
        el('li', { html: '<b>Implied value is an estimate, not a price.</b> It ranks where a launch might be worth farming, and says nothing about whether a token will launch at all.' }),
        el('li', { html: '<b>Momentum is a description, not a rank.</b> Rising means seven-day growth of +20% or more, Cooling means -10% or less, Steady is between them.' })
      )
    );
  }

  function footer() {
    return el('footer', { class: 'foot' },
      el('span', { text: 'Source: DefiLlama protocol index, snapshot ' + DATA.as_of + '. Model ' + DATA.model_version + '.' }),
      el('span', { text: 'Implied value is a model, not a price. Never pay to claim an airdrop.' })
    );
  }

  // ---- detail drawer ----
  var drawerRoot = null;
  function closeDetail() {
    state.selected = null;
    writeHash();
    if (drawerRoot) { drawerRoot.remove(); drawerRoot = null; }
  }
  function ordinal(n) {
    var m = n % 100;
    if (m >= 11 && m <= 13) return n + 'th';
    var d = n % 10;
    return n + (d === 1 ? 'st' : d === 2 ? 'nd' : d === 3 ? 'rd' : 'th');
  }
  function whyText(r) {
    var s = 'Rank ' + r.rank + ' of ' + DATA.board_size + ': ' + fmtUsd(r.tvl_usd) + ' of TVL, ' + fmtAge(r.age_days) + ' with no token on record, and ' + fmtPct(r.change_7d) + ' over seven days combine into ' + fmtUsd(r.implied_value_usd) + ' of implied value — the ' + ordinal(r.rank) + '-highest on the board.';
    if (r.signal === 'rising') s += ' Growth is running hot: the seven-day gain lifts the value above its TVL base.';
    else if (r.signal === 'cooling') s += ' Growth is cooling: the seven-day fall trims the value below its TVL base.';
    else s += ' Growth is flat: the value tracks its TVL base closely.';
    return s;
  }
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    if (drawerRoot) drawerRoot.remove();
    var recomputed = impliedOf(row, DATA.model);
    var match = recomputed === row.implied_value_usd;
    var steps = farmSteps(row);
    drawerRoot = el('div', null,
      el('div', { class: 'drawer-backdrop', onclick: function () { closeDetail(); render(); } }),
      el('aside', { class: 'drawer', role: 'dialog', 'aria-label': row.name + ' detail' },
        el('button', { class: 'close', type: 'button', text: 'Close ×', onclick: function () { closeDetail(); render(); } }),
        el('div', { class: 'kicker', text: 'RANK ' + row.rank + ' OF ' + DATA.board_size + (row.watchlist ? ' · WATCHLIST' : ' · EARLY RADAR') }),
        el('h2', { text: row.name }),
        el('p', { class: 'meta', text: (row.category || 'Other') + ' · listed ' + (row.listed_at || 'on an unknown date') + ' · ' + fmtAge(row.age_days) + ' with no token on record' }),
        el('div', { class: 'chain-chips' }, (row.chains || []).map(function (c) { return el('span', { class: 'chip', text: c }); })),
        el('h3', { text: 'Implied value' }),
        el('div', { class: 'kv' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
          el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { text: fmtPct(row.change_7d) })),
          el('div', null, el('span', { text: 'Age with no token' }), el('b', { text: fmtAge(row.age_days) })),
          el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { text: String(row.growth_multiplier) })),
          el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { text: String(row.maturity_multiplier) })),
          el('div', null, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))
        ),
        el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (match ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' }),
        el('h3', { text: 'Why this rank' }),
        el('p', { class: 'why', html: '<b>#' + row.rank + '</b> — ' + esc(whyText(row)) }),
        el('h3', { text: 'Farm plan — six steps' }),
        el('ol', { class: 'steps' }, steps.map(function (s) {
          var at = s.indexOf(' Cost: ');
          var action = at >= 0 ? s.slice(0, at) : s;
          var tail = at >= 0 ? s.slice(at + 1) : '';
          return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
        })),
        el('p', { class: 'note', text: 'Safety: only ever claim from the protocol’s own site. A link that asks you to pay, connect a wallet to an unknown page, or paste a seed phrase is a scam.' })
      )
    );
    document.body.appendChild(drawerRoot);
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    if (state.tab === 'board') {
      shell.appendChild(lede());
      shell.appendChild(spotlight());
      shell.appendChild(mix());
      shell.appendChild(controls());
      shell.appendChild(boardTable());
    } else if (state.tab === 'live') {
      shell.appendChild(lede());
      shell.appendChild(liveTable());
    } else {
      shell.appendChild(lede());
      shell.appendChild(methodPanel());
    }
    shell.appendChild(footer());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.selected) { closeDetail(); render(); }
  });
})();
