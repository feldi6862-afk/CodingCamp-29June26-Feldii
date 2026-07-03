/* Aura Timer — js/app.js */
var AuraTimer = AuraTimer || {};

AuraTimer.Storage = (function () {
  var KEYS = {
    TASKS:       'aura_tasks',
    LINKS:       'aura_links',
    NAME:        'aura_name',
    DURATION:    'aura_duration',
    SORT_OPTION: 'aura_sort',
    THEME:       'aura_theme'
  };

  function get(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : null;
    } catch (e) {
      console.warn('AuraTimer.Storage: failed to read key "' + key + '"', e);
      return null;
    }
  }

  function set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn('AuraTimer.Storage: failed to write key "' + key + '"', e);
      onWriteError();
    }
  }

  function remove(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      // Silently ignore remove errors
    }
  }

  function onWriteError() {
    var toast = document.createElement('div');
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
    toast.style.cssText = [
      'position:fixed',
      'bottom:1.25rem',
      'right:1.25rem',
      'z-index:9999',
      'background:#b91c1c',
      'color:#fff',
      'padding:0.75rem 1rem',
      'border-radius:0.375rem',
      'box-shadow:0 4px 12px rgba(0,0,0,0.25)',
      'display:flex',
      'align-items:center',
      'gap:0.75rem',
      'font-family:inherit',
      'font-size:0.9rem',
      'max-width:20rem'
    ].join(';');

    var message = document.createElement('span');
    message.textContent = 'Could not save data — storage may be full or unavailable.';

    var dismissBtn = document.createElement('button');
    dismissBtn.textContent = '✕';
    dismissBtn.setAttribute('aria-label', 'Dismiss');
    dismissBtn.style.cssText = [
      'background:transparent',
      'border:none',
      'color:#fff',
      'cursor:pointer',
      'font-size:1rem',
      'line-height:1',
      'padding:0',
      'flex-shrink:0'
    ].join(';');

    toast.appendChild(message);
    toast.appendChild(dismissBtn);

    var dismissed = false;

    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }

    dismissBtn.addEventListener('click', dismiss);

    document.body.appendChild(toast);

    // Auto-dismiss after 3 seconds (≥ 3 s visibility guaranteed)
    setTimeout(dismiss, 3000);
  }

  return {
    KEYS:   KEYS,
    get:    get,
    set:    set,
    remove: remove
  };
})();

AuraTimer.utils = (function () {

  // ── Formatting ──────────────────────────────────────────────────────────────

  /**
   * formatTime(date) → "HH:MM:SS" (zero-padded, local time)
   */
  function formatTime(date) {
    var h = date.getHours();
    var m = date.getMinutes();
    var s = date.getSeconds();
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }

  /**
   * formatDate(date) → "DayOfWeek, Month D, YYYY"  e.g. "Friday, July 3, 2026"
   */
  function formatDate(date) {
    var days   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    var months = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];
    var dow   = days[date.getDay()];
    var month = months[date.getMonth()];
    var day   = date.getDate();
    var year  = date.getFullYear();
    return dow + ', ' + month + ' ' + day + ', ' + year;
  }

  /**
   * getGreeting(hour) — hour ∈ [0, 23] → greeting string
   *   morning   5–11  → "Good morning"
   *   afternoon 12–17 → "Good afternoon"
   *   evening   18–20 → "Good evening"
   *   night     21–23 and 0–4 → "Good night"
   */
  function getGreeting(hour) {
    if (hour >= 5  && hour <= 11) return 'Good morning';
    if (hour >= 12 && hour <= 17) return 'Good afternoon';
    if (hour >= 18 && hour <= 20) return 'Good evening';
    return 'Good night'; // 21–23 and 0–4
  }

  /**
   * formatSeconds(totalSeconds) — integer [0, 7200] → "MM:SS" (zero-padded)
   * e.g. 90 → "01:30"
   */
  function formatSeconds(totalSeconds) {
    var mins = Math.floor(totalSeconds / 60);
    var secs = totalSeconds % 60;
    return pad2(mins) + ':' + pad2(secs);
  }

  // ── Validation ───────────────────────────────────────────────────────────────

  /**
   * validateName(raw)
   *   trimmed length [1, 50] → { ok: true, value: trimmed }
   *   empty or > 50 chars    → { ok: false, error: 'Name must be 50 characters or fewer' }
   */
  function validateName(raw) {
    var trimmed = (raw || '').trim();
    if (trimmed.length >= 1 && trimmed.length <= 50) {
      return { ok: true, value: trimmed };
    }
    return { ok: false, error: 'Name must be 50 characters or fewer' };
  }

  /**
   * validateDuration(raw)
   *   integer string in [1, 120] → { ok: true, value: integer }
   *   non-numeric, decimal, empty, or out-of-range
   *     → { ok: false, error: 'Duration must be between 1 and 120 minutes' }
   */
  function validateDuration(raw) {
    var s = (raw || '').trim();
    // Must be a non-empty string of digits only (no decimal point, no sign)
    if (!/^\d+$/.test(s)) {
      return { ok: false, error: 'Duration must be between 1 and 120 minutes' };
    }
    var n = parseInt(s, 10);
    if (n >= 1 && n <= 120) {
      return { ok: true, value: n };
    }
    return { ok: false, error: 'Duration must be between 1 and 120 minutes' };
  }

  /**
   * validateTaskText(raw)
   *   trimmed length [1, 250] → { ok: true, value: trimmed }
   *   empty / whitespace-only → { ok: false, error: 'Task cannot be empty' }
   *   trimmed length > 250    → { ok: false, error: 'Task must be 250 characters or fewer' }
   */
  function validateTaskText(raw) {
    var trimmed = (raw || '').trim();
    if (trimmed.length === 0) {
      return { ok: false, error: 'Task cannot be empty' };
    }
    if (trimmed.length > 250) {
      return { ok: false, error: 'Task must be 250 characters or fewer' };
    }
    return { ok: true, value: trimmed };
  }

  /**
   * isDuplicate(tasks, text, excludeIndex)
   *   Returns true if any task (except the one at excludeIndex) has the same
   *   trimmed, lower-cased text as the supplied text.
   */
  function isDuplicate(tasks, text, excludeIndex) {
    var normalised = (text || '').trim().toLowerCase();
    for (var i = 0; i < tasks.length; i++) {
      if (i === excludeIndex) continue;
      if ((tasks[i].text || '').trim().toLowerCase() === normalised) {
        return true;
      }
    }
    return false;
  }

  /**
   * getSortedTasks(tasks, option)
   *   Returns a sorted COPY; original array is not mutated.
   *   'Alphabetical (A–Z)'        — case-insensitive ascending; ties by order
   *   'Status (incomplete first)' — incomplete before complete; within groups by order
   *   anything else               — copy in insertion order (sorted by order)
   */
  function getSortedTasks(tasks, option) {
    var copy = tasks.slice();

    if (option === 'Alphabetical (A\u2013Z)') {
      copy.sort(function (a, b) {
        var ta = (a.text || '').toLowerCase();
        var tb = (b.text || '').toLowerCase();
        if (ta < tb) return -1;
        if (ta > tb) return 1;
        // Stable tie-break by insertion order
        return (a.order || 0) - (b.order || 0);
      });
      return copy;
    }

    if (option === 'Status (incomplete first)') {
      copy.sort(function (a, b) {
        var ca = a.completed ? 1 : 0;
        var cb = b.completed ? 1 : 0;
        if (ca !== cb) return ca - cb;
        return (a.order || 0) - (b.order || 0);
      });
      return copy;
    }

    // Default: insertion order
    copy.sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    });
    return copy;
  }

  /**
   * validateLink(label, url)
   *   label trimmed [1, 100] AND url starts with 'http://' or 'https://'
   *   AND url trimmed [1, 2048]
   *     → { ok: true }
   *   else → { ok: false, error: 'A valid label and URL are required' }
   */
  function validateLink(label, url) {
    var trimmedLabel = (label || '').trim();
    var trimmedUrl   = (url   || '').trim();

    var labelOk = trimmedLabel.length >= 1 && trimmedLabel.length <= 100;
    var urlOk   = trimmedUrl.length >= 1 &&
                  trimmedUrl.length <= 2048 &&
                  (trimmedUrl.indexOf('http://') === 0 ||
                   trimmedUrl.indexOf('https://') === 0);

    if (labelOk && urlOk) {
      return { ok: true };
    }
    return { ok: false, error: 'A valid label and URL are required' };
  }

  /**
   * buildGreetingText(period, name)
   *   name truthy  → "Good [period], [Name]!"
   *   name falsy   → "Good [period]"
   *   period is the word after "Good " (e.g. "morning", "afternoon", …)
   *   BUT callers may pass the full greeting phrase ("Good morning") or just
   *   the period word.  This function accepts the period WORD only.
   */
  function buildGreetingText(period, name) {
    var trimmedName = (name || '').trim();
    if (trimmedName) {
      return 'Good ' + period + ', ' + trimmedName + '!';
    }
    return 'Good ' + period;
  }

  // ── Private helpers ──────────────────────────────────────────────────────────

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  return {
    formatTime:       formatTime,
    formatDate:       formatDate,
    getGreeting:      getGreeting,
    formatSeconds:    formatSeconds,
    validateName:     validateName,
    validateDuration: validateDuration,
    validateTaskText: validateTaskText,
    isDuplicate:      isDuplicate,
    getSortedTasks:   getSortedTasks,
    validateLink:     validateLink,
    buildGreetingText: buildGreetingText
  };
})();

// ─────────────────────────────────────────────────────────────────────────────
// Theme Module
// ─────────────────────────────────────────────────────────────────────────────
AuraTimer.Theme = (function () {
  var _current = 'light';

  function apply(theme) {
    _current = (theme === 'dark') ? 'dark' : 'light';
    document.body.classList.remove('theme-light', 'theme-dark');
    document.body.classList.add('theme-' + _current);
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.textContent = _current === 'dark' ? '☀️ Light Mode' : '🌙 Dark Mode';
      btn.setAttribute('aria-pressed', String(_current === 'dark'));
    }
  }

  function toggle() {
    var next = _current === 'dark' ? 'light' : 'dark';
    AuraTimer.Storage.set(AuraTimer.Storage.KEYS.THEME, next);
    apply(next);
  }

  function load() {
    var saved = AuraTimer.Storage.get(AuraTimer.Storage.KEYS.THEME);
    if (saved === 'light' || saved === 'dark') {
      apply(saved);
    } else {
      // Fall back to OS preference
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      apply(prefersDark ? 'dark' : 'light');
    }
    // Wire toggle button
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.addEventListener('click', toggle);
    }
  }

  function current() {
    return _current;
  }

  return { apply: apply, toggle: toggle, load: load, current: current };
})();

// ─────────────────────────────────────────────────────────────────────────────
// Greeting Module
// ─────────────────────────────────────────────────────────────────────────────
AuraTimer.Greeting = (function () {
  var _name = '';
  var _intervalId = null;

  function tick() {
    var now = new Date();
    var clockEl = document.getElementById('clock');
    var dateEl  = document.getElementById('date');
    var greetEl = document.getElementById('greeting');
    if (clockEl) clockEl.textContent = AuraTimer.utils.formatTime(now);
    if (dateEl)  dateEl.textContent  = AuraTimer.utils.formatDate(now);
    if (greetEl) {
      var fullGreeting = AuraTimer.utils.getGreeting(now.getHours());
      // getGreeting returns "Good morning" etc — extract period word
      var period = fullGreeting.replace('Good ', '');
      greetEl.textContent = AuraTimer.utils.buildGreetingText(period, _name);
    }
  }

  function submitName(raw) {
    var errorEl = document.getElementById('name-error');
    var inputEl = document.getElementById('name-input');
    if (errorEl) errorEl.textContent = '';

    // Clearing the field removes name
    var trimmed = (raw || '').trim();
    if (trimmed === '') {
      _name = '';
      AuraTimer.Storage.remove(AuraTimer.Storage.KEYS.NAME);
      tick();
      return;
    }

    var result = AuraTimer.utils.validateName(raw);
    if (!result.ok) {
      if (errorEl) errorEl.textContent = result.error;
      return;
    }
    _name = result.value;
    AuraTimer.Storage.set(AuraTimer.Storage.KEYS.NAME, _name);
    tick();
  }

  function init() {
    var saved = AuraTimer.Storage.get(AuraTimer.Storage.KEYS.NAME);
    _name = (typeof saved === 'string' && saved.trim()) ? saved.trim() : '';

    // Pre-fill input with saved name
    var inputEl = document.getElementById('name-input');
    if (inputEl && _name) inputEl.value = _name;

    tick();
    if (_intervalId) clearInterval(_intervalId);
    _intervalId = setInterval(tick, 1000);

    // Wire name form
    var form = document.getElementById('name-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var inp = document.getElementById('name-input');
        submitName(inp ? inp.value : '');
      });
      // Clear error on input change
      var inp2 = document.getElementById('name-input');
      if (inp2) {
        inp2.addEventListener('input', function () {
          var err = document.getElementById('name-error');
          if (err) err.textContent = '';
        });
      }
    }
  }

  return { init: init, tick: tick, submitName: submitName };
})();

// ─────────────────────────────────────────────────────────────────────────────
// Timer Module
// ─────────────────────────────────────────────────────────────────────────────
AuraTimer.Timer = (function () {
  var _duration        = 25;   // minutes
  var _remainingSeconds = 1500; // seconds
  var _intervalId      = null;
  var _state           = 'idle'; // 'idle' | 'running' | 'paused'

  function render() {
    var el = document.getElementById('timer-display');
    if (el) el.textContent = AuraTimer.utils.formatSeconds(_remainingSeconds);
  }

  function updateControls(state) {
    _state = state;
    var startBtn    = document.getElementById('timer-start');
    var stopBtn     = document.getElementById('timer-stop');
    var resetBtn    = document.getElementById('timer-reset');
    var durationInp = document.getElementById('duration-input');

    if (!startBtn) return;

    if (state === 'running') {
      startBtn.disabled    = true;
      stopBtn.disabled     = false;
      resetBtn.disabled    = false;
      if (durationInp) durationInp.disabled = true;
    } else if (state === 'paused') {
      startBtn.disabled    = false;
      stopBtn.disabled     = true;
      resetBtn.disabled    = false;
      if (durationInp) durationInp.disabled = false;
    } else { // idle
      startBtn.disabled    = false;
      stopBtn.disabled     = true;
      resetBtn.disabled    = false;
      if (durationInp) durationInp.disabled = false;
    }
  }

  function start() {
    if (_intervalId) return;
    updateControls('running');
    _intervalId = setInterval(countdown, 1000);
  }

  function stop() {
    clearInterval(_intervalId);
    _intervalId = null;
    updateControls('paused');
  }

  function reset() {
    clearInterval(_intervalId);
    _intervalId = null;
    _remainingSeconds = _duration * 60;
    render();
    updateControls('idle');
    // Hide alert if visible
    var alertEl = document.getElementById('timer-alert');
    if (alertEl) alertEl.hidden = true;
  }

  function countdown() {
    if (_remainingSeconds > 0) {
      _remainingSeconds--;
      render();
      if (_remainingSeconds === 0) {
        onComplete();
      }
    }
  }

  function onComplete() {
    clearInterval(_intervalId);
    _intervalId = null;
    updateControls('idle');
    // Visual alert
    var alertEl = document.getElementById('timer-alert');
    if (alertEl) alertEl.hidden = false;
    // Audio alert
    var audio = document.getElementById('timer-audio');
    if (audio) {
      audio.play().catch(function () { /* ignore audio errors */ });
    }
  }

  function setDuration(raw) {
    var errorEl = document.getElementById('duration-error');
    if (errorEl) errorEl.textContent = '';
    var result = AuraTimer.utils.validateDuration(raw);
    if (!result.ok) {
      if (errorEl) errorEl.textContent = result.error;
      return;
    }
    _duration = result.value;
    AuraTimer.Storage.set(AuraTimer.Storage.KEYS.DURATION, _duration);
    // Update input display
    var inp = document.getElementById('duration-input');
    if (inp) inp.value = _duration;
    reset();
  }

  function init() {
    var saved = AuraTimer.Storage.get(AuraTimer.Storage.KEYS.DURATION);
    if (typeof saved === 'number' && saved >= 1 && saved <= 120) {
      _duration = saved;
    } else {
      _duration = 25;
    }
    _remainingSeconds = _duration * 60;

    var inp = document.getElementById('duration-input');
    if (inp) inp.value = _duration;

    render();
    updateControls('idle');

    // Wire buttons
    var startBtn = document.getElementById('timer-start');
    var stopBtn  = document.getElementById('timer-stop');
    var resetBtn = document.getElementById('timer-reset');
    if (startBtn) startBtn.addEventListener('click', start);
    if (stopBtn)  stopBtn.addEventListener('click', stop);
    if (resetBtn) resetBtn.addEventListener('click', reset);

    // Wire duration form
    var form = document.getElementById('duration-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var dInp = document.getElementById('duration-input');
        setDuration(dInp ? dInp.value : '');
      });
      var dInp2 = document.getElementById('duration-input');
      if (dInp2) {
        dInp2.addEventListener('input', function () {
          var err = document.getElementById('duration-error');
          if (err) err.textContent = '';
        });
      }
    }
  }

  return {
    init: init,
    start: start,
    stop: stop,
    reset: reset,
    countdown: countdown,
    onComplete: onComplete,
    setDuration: setDuration,
    updateControls: updateControls
  };
})();

// ─────────────────────────────────────────────────────────────────────────────
// Todo Module
// ─────────────────────────────────────────────────────────────────────────────
AuraTimer.Todo = (function () {
  var _tasks       = [];
  var _sortOption  = '';
  var _orderCounter = 0;

  function persist() {
    AuraTimer.Storage.set(AuraTimer.Storage.KEYS.TASKS, _tasks);
  }

  function render() {
    var listEl = document.getElementById('todo-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    var sorted = AuraTimer.utils.getSortedTasks(_tasks, _sortOption);
    sorted.forEach(function (task) {
      // Find real index in _tasks array
      var realIndex = -1;
      for (var i = 0; i < _tasks.length; i++) {
        if (_tasks[i].id === task.id) { realIndex = i; break; }
      }

      var li = document.createElement('li');
      li.className = 'todo-item' + (task.completed ? ' todo-item--done' : '');
      li.dataset.id = task.id;

      // Checkbox
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = task.completed;
      cb.className = 'todo-checkbox';
      cb.setAttribute('aria-label', 'Mark complete');
      (function (idx) {
        cb.addEventListener('change', function () { toggleComplete(idx); });
      }(realIndex));

      // Text span
      var span = document.createElement('span');
      span.className = 'todo-text';
      span.textContent = task.text;

      // Edit button
      var editBtn = document.createElement('button');
      editBtn.textContent = '✏️';
      editBtn.className = 'btn btn-icon';
      editBtn.setAttribute('aria-label', 'Edit task');
      (function (idx) {
        editBtn.addEventListener('click', function () { beginEdit(idx); });
      }(realIndex));

      // Delete button
      var delBtn = document.createElement('button');
      delBtn.textContent = '🗑️';
      delBtn.className = 'btn btn-icon btn-danger';
      delBtn.setAttribute('aria-label', 'Delete task');
      (function (idx) {
        delBtn.addEventListener('click', function () { deleteTask(idx); });
      }(realIndex));

      li.appendChild(cb);
      li.appendChild(span);
      li.appendChild(editBtn);
      li.appendChild(delBtn);
      listEl.appendChild(li);
    });
  }

  function addTask(raw) {
    var errorEl = document.getElementById('todo-error');
    if (errorEl) errorEl.textContent = '';

    var result = AuraTimer.utils.validateTaskText(raw);
    if (!result.ok) {
      if (errorEl) errorEl.textContent = result.error;
      return;
    }
    if (AuraTimer.utils.isDuplicate(_tasks, result.value, -1)) {
      if (errorEl) errorEl.textContent = 'Task already exists';
      return;
    }
    _tasks.push({
      id:        String(Date.now()),
      text:      result.value,
      completed: false,
      order:     _orderCounter++
    });
    persist();
    render();
    // Clear input
    var inp = document.getElementById('todo-input');
    if (inp) inp.value = '';
  }

  function deleteTask(index) {
    if (index < 0 || index >= _tasks.length) return;
    _tasks.splice(index, 1);
    persist();
    render();
  }

  function beginEdit(index) {
    if (index < 0 || index >= _tasks.length) return;
    var listEl = document.getElementById('todo-list');
    if (!listEl) return;

    // Find the li by task id
    var task = _tasks[index];
    var li = listEl.querySelector('[data-id="' + task.id + '"]');
    if (!li) return;

    li.innerHTML = '';

    var inp = document.createElement('input');
    inp.type = 'text';
    inp.value = task.text;
    inp.className = 'todo-edit-input';
    inp.setAttribute('aria-label', 'Edit task text');

    var confirmBtn = document.createElement('button');
    confirmBtn.textContent = '✔';
    confirmBtn.className = 'btn btn-primary btn-icon';
    confirmBtn.setAttribute('aria-label', 'Confirm edit');

    var cancelBtn = document.createElement('button');
    cancelBtn.textContent = '✖';
    cancelBtn.className = 'btn btn-secondary btn-icon';
    cancelBtn.setAttribute('aria-label', 'Cancel edit');

    var errSpan = document.createElement('span');
    errSpan.className = 'error-msg';
    errSpan.setAttribute('role', 'alert');

    confirmBtn.addEventListener('click', function () {
      confirmEdit(index, inp.value, errSpan);
    });
    cancelBtn.addEventListener('click', function () {
      cancelEdit();
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { confirmEdit(index, inp.value, errSpan); }
      if (e.key === 'Escape') { cancelEdit(); }
    });

    li.appendChild(inp);
    li.appendChild(confirmBtn);
    li.appendChild(cancelBtn);
    li.appendChild(errSpan);
    inp.focus();
  }

  function confirmEdit(index, raw, errSpanOverride) {
    var errorEl = errSpanOverride || document.getElementById('todo-error');
    if (errorEl) errorEl.textContent = '';

    var result = AuraTimer.utils.validateTaskText(raw);
    if (!result.ok) {
      if (errorEl) errorEl.textContent = result.error;
      return;
    }
    if (AuraTimer.utils.isDuplicate(_tasks, result.value, index)) {
      if (errorEl) errorEl.textContent = 'Task already exists';
      return;
    }
    _tasks[index].text = result.value;
    persist();
    render();
  }

  function cancelEdit() {
    render();
  }

  function toggleComplete(index) {
    if (index < 0 || index >= _tasks.length) return;
    _tasks[index].completed = !_tasks[index].completed;
    persist();
    render();
  }

  function setSort(option) {
    _sortOption = option;
    AuraTimer.Storage.set(AuraTimer.Storage.KEYS.SORT_OPTION, _sortOption);
    render();
  }

  function init() {
    try {
      var saved = AuraTimer.Storage.get(AuraTimer.Storage.KEYS.TASKS);
      if (Array.isArray(saved)) {
        _tasks = saved;
        // Re-sync order counter
        _tasks.forEach(function (t) {
          if (typeof t.order === 'number' && t.order >= _orderCounter) {
            _orderCounter = t.order + 1;
          }
        });
      } else {
        _tasks = [];
      }
    } catch (e) {
      _tasks = [];
    }

    try {
      var savedSort = AuraTimer.Storage.get(AuraTimer.Storage.KEYS.SORT_OPTION);
      var validOpts = ['Alphabetical (A\u2013Z)', 'Status (incomplete first)'];
      if (typeof savedSort === 'string' && validOpts.indexOf(savedSort) !== -1) {
        _sortOption = savedSort;
      } else if (savedSort !== null && savedSort !== '') {
        // Unrecognised — clear it
        AuraTimer.Storage.remove(AuraTimer.Storage.KEYS.SORT_OPTION);
        _sortOption = '';
      }
    } catch (e) {
      _sortOption = '';
    }

    // Sync sort select UI
    var sel = document.getElementById('sort-select');
    if (sel) sel.value = _sortOption;

    render();

    // Wire add form
    var form = document.getElementById('todo-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var inp = document.getElementById('todo-input');
        addTask(inp ? inp.value : '');
      });
      var todoInp = document.getElementById('todo-input');
      if (todoInp) {
        todoInp.addEventListener('input', function () {
          var err = document.getElementById('todo-error');
          if (err) err.textContent = '';
        });
      }
    }

    // Wire sort select
    if (sel) {
      sel.addEventListener('change', function () {
        setSort(sel.value);
      });
    }
  }

  return {
    init: init,
    addTask: addTask,
    deleteTask: deleteTask,
    beginEdit: beginEdit,
    confirmEdit: confirmEdit,
    cancelEdit: cancelEdit,
    toggleComplete: toggleComplete,
    setSort: setSort,
    render: render
  };
})();

// ─────────────────────────────────────────────────────────────────────────────
// Quick Links Module
// ─────────────────────────────────────────────────────────────────────────────
AuraTimer.QuickLinks = (function () {
  var _links = [];
  var MAX_LINKS = 50;

  function persist() {
    AuraTimer.Storage.set(AuraTimer.Storage.KEYS.LINKS, _links);
  }

  function render() {
    var panelEl = document.getElementById('quicklinks-list');
    if (!panelEl) return;
    panelEl.innerHTML = '';
    _links.forEach(function (link, index) {
      var wrapper = document.createElement('div');
      wrapper.className = 'quicklink-item';

      var a = document.createElement('a');
      a.href = link.url;
      a.textContent = link.label;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'btn btn-link';

      var delBtn = document.createElement('button');
      delBtn.textContent = '✕';
      delBtn.className = 'btn btn-icon btn-danger';
      delBtn.setAttribute('aria-label', 'Delete link');
      (function (idx) {
        delBtn.addEventListener('click', function () { deleteLink(idx); });
      }(index));

      wrapper.appendChild(a);
      wrapper.appendChild(delBtn);
      panelEl.appendChild(wrapper);
    });
  }

  function addLink(rawLabel, rawUrl) {
    var errorEl = document.getElementById('quicklinks-error');
    if (errorEl) errorEl.textContent = '';

    var result = AuraTimer.utils.validateLink(rawLabel, rawUrl);
    if (!result.ok) {
      if (errorEl) errorEl.textContent = result.error;
      return;
    }
    if (_links.length >= MAX_LINKS) {
      if (errorEl) errorEl.textContent = 'Maximum of 50 links reached';
      return;
    }
    _links.push({
      id:    String(Date.now()),
      label: (rawLabel || '').trim(),
      url:   (rawUrl   || '').trim()
    });
    persist();
    render();
    // Clear inputs
    var lbl = document.getElementById('link-label-input');
    var url = document.getElementById('link-url-input');
    if (lbl) lbl.value = '';
    if (url) url.value = '';
  }

  function deleteLink(index) {
    if (index < 0 || index >= _links.length) return;
    _links.splice(index, 1);
    persist();
    render();
  }

  function init() {
    try {
      var saved = AuraTimer.Storage.get(AuraTimer.Storage.KEYS.LINKS);
      _links = Array.isArray(saved) ? saved : [];
    } catch (e) {
      _links = [];
    }
    render();

    var form = document.getElementById('quicklinks-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var lbl = document.getElementById('link-label-input');
        var url = document.getElementById('link-url-input');
        addLink(lbl ? lbl.value : '', url ? url.value : '');
      });
      // Clear error on input
      var inputs = form.querySelectorAll('input');
      inputs.forEach(function (inp) {
        inp.addEventListener('input', function () {
          var err = document.getElementById('quicklinks-error');
          if (err) err.textContent = '';
        });
      });
    }
  }

  return { init: init, addLink: addLink, deleteLink: deleteLink, render: render };
})();

// ─────────────────────────────────────────────────────────────────────────────
// App Init
// ─────────────────────────────────────────────────────────────────────────────
AuraTimer.init = function () {
  AuraTimer.Theme.load();
  AuraTimer.Greeting.init();
  AuraTimer.Timer.init();
  AuraTimer.Todo.init();
  AuraTimer.QuickLinks.init();
};

document.addEventListener('DOMContentLoaded', AuraTimer.init);
