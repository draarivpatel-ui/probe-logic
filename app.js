(function () {
  'use strict';
  var PL = window.ProbeLogic;
  var ORDER = ['XOR', 'AND', 'OR', 'NAND', 'NOR', 'XNOR', 'A', 'B'];
  var challengeIndex = 0;
  var observations = {};
  var selected = null;
  var logEntries = [];
  var lastCandidateKey = null;
  var lastReading = null;

  var runBtn = document.getElementById('run');
  var nextBtn = document.getElementById('next');
  var resetBtn = document.getElementById('reset');
  var judgeBtn = document.getElementById('judge-demo');
  var judgeResultEl = document.getElementById('judge-result');
  var judgeStepsEl = document.getElementById('judge-steps');
  var statusEl = document.getElementById('status');
  var detailEl = document.getElementById('split-detail');
  var logEl = document.getElementById('log');
  var tableHost = document.getElementById('candidate-table');
  var radios = Array.prototype.slice.call(document.querySelectorAll('input[name="probe"]'));
  var svg = {
    diagram: document.getElementById('split'),
    trunk: document.getElementById('split-trunk-count'),
    zeroBar: document.getElementById('split-zero-bar'),
    oneBar: document.getElementById('split-one-bar'),
    zeroCount: document.getElementById('split-zero-count'),
    oneCount: document.getElementById('split-one-count')
  };

  function hiddenGate() {
    return ORDER[challengeIndex];
  }

  function choiceFor(analysis, input) {
    var found = null;
    analysis.choices.forEach(function (choice) {
      if (choice.input === input) found = choice;
    });
    return found;
  }

  function renderProbes(analysis) {
    var solved = analysis.candidates.length <= 1;
    radios.forEach(function (radio) {
      var used = Object.prototype.hasOwnProperty.call(observations, radio.value);
      radio.disabled = used || solved;
      radio.checked = radio.value === selected;
      var badge = radio.parentNode.querySelector('.badge');
      badge.hidden = radio.value !== analysis.recommended;
    });
  }

  function renderSplit(analysis) {
    var total = analysis.candidates.length;
    var choice = choiceFor(analysis, selected);
    svg.diagram.toggleAttribute('hidden', !choice);
    var zero = choice ? choice.zero : 0;
    var one = choice ? choice.one : 0;
    var scale = total ? 138 / total : 0;
    svg.trunk.textContent = total + (total === 1 ? ' candidate gate' : ' candidate gates');
    svg.zeroBar.setAttribute('width', String(zero === 0 ? 0 : Math.max(2, Math.round(zero * scale))));
    svg.oneBar.setAttribute('width', String(one === 0 ? 0 : Math.max(2, Math.round(one * scale))));
    svg.zeroCount.setAttribute('x', String(216 + (zero === 0 ? 0 : Math.max(2, Math.round(zero * scale)))));
    svg.oneCount.setAttribute('x', String(216 + (one === 0 ? 0 : Math.max(2, Math.round(one * scale)))));
    svg.zeroCount.textContent = zero + (zero === 1 ? ' gate' : ' gates');
    svg.oneCount.textContent = one + (one === 1 ? ' gate' : ' gates');
    if (analysis.recommended) {
      var rec = choiceFor(analysis, analysis.recommended);
      var detail = 'Recommended probe is A B = ' + analysis.recommended +
        ': it splits the ' + total + ' remaining gates ' + rec.zero + ' to ' + rec.one +
        ', the most even split available.';
      if (choice && selected !== analysis.recommended) {
        detail += ' You chose A B = ' + selected + ', which splits ' + choice.zero +
          ' to ' + choice.one + ' instead.';
      }
      detailEl.textContent = detail;
    } else if (analysis.candidates.length === 1) {
      detailEl.textContent = 'No further probe can help: only one gate fits every reading so far.';
    } else {
      detailEl.textContent = 'No candidate gate fits the readings.';
    }
  }

  function renderStatus(analysis) {
    // The measured bit is prepended so the role="status" region announces
    // the probe outcome itself, not just the resulting candidate count.
    var prefix = lastReading ?
      'Read ' + lastReading.bit + ' on A B = ' + lastReading.input + '. ' : '';
    if (analysis.candidates.length === 1) {
      statusEl.textContent = prefix + 'Solved: the hidden gate is ' + analysis.candidates[0] +
        ', the only gate matching every reading. Start the next challenge when ready.';
    } else if (analysis.candidates.length === 0) {
      statusEl.textContent = prefix + 'No candidate gates remain.';
    } else {
      statusEl.textContent = prefix + analysis.candidates.length +
        ' candidate gates remain; the hidden gate stays sealed until exactly one survives.';
    }
  }

  function renderTable(analysis) {
    var table = document.createElement('table');
    var caption = document.createElement('caption');
    caption.textContent = 'Truth-table register of all eight gates; a ruled-out row stays listed with its status.';
    table.appendChild(caption);
    var thead = document.createElement('thead');
    var top = document.createElement('tr');
    var gateTh = document.createElement('th');
    gateTh.scope = 'col';
    gateTh.rowSpan = 2;
    gateTh.textContent = 'Gate';
    var pairTh = document.createElement('th');
    pairTh.scope = 'colgroup';
    pairTh.colSpan = 4;
    pairTh.textContent = 'A B inputs';
    var statusTh = document.createElement('th');
    statusTh.scope = 'col';
    statusTh.rowSpan = 2;
    statusTh.textContent = 'Status';
    top.appendChild(gateTh);
    top.appendChild(pairTh);
    top.appendChild(statusTh);
    var sub = document.createElement('tr');
    PL.inputs.forEach(function (input) {
      var th = document.createElement('th');
      th.scope = 'col';
      th.className = 'bits';
      th.textContent = input;
      sub.appendChild(th);
    });
    thead.appendChild(top);
    thead.appendChild(sub);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');
    Object.keys(PL.patterns).forEach(function (gate) {
      var alive = analysis.candidates.indexOf(gate) !== -1;
      var tr = document.createElement('tr');
      if (!alive) tr.classList.add('eliminated');
      var name = document.createElement('th');
      name.scope = 'row';
      name.textContent = gate;
      tr.appendChild(name);
      PL.inputs.forEach(function (input) {
        var td = document.createElement('td');
        td.className = 'bits';
        td.textContent = String(PL.output(gate, input));
        if (Object.prototype.hasOwnProperty.call(observations, input)) td.classList.add('probed');
        tr.appendChild(td);
      });
      var status = document.createElement('td');
      status.className = 'row-status';
      status.textContent = alive ? 'Candidate' : 'Eliminated';
      tr.appendChild(status);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    tableHost.textContent = '';
    tableHost.appendChild(table);
    var key = analysis.candidates.join('|');
    if (lastCandidateKey !== null && key !== lastCandidateKey) {
      tableHost.classList.remove('changed');
      void tableHost.offsetWidth;
      tableHost.classList.add('changed');
    }
    lastCandidateKey = key;
  }

  function renderLog() {
    logEl.textContent = '';
    if (!logEntries.length) {
      var empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'No probes run yet.';
      logEl.appendChild(empty);
      return;
    }
    logEntries.forEach(function (entry, index) {
      var li = document.createElement('li');
      li.appendChild(document.createTextNode('Probed A B = '));
      var input = document.createElement('span');
      input.className = 'bits';
      input.textContent = entry.input;
      li.appendChild(input);
      li.appendChild(document.createTextNode(' and read '));
      var bit = document.createElement('span');
      bit.className = 'bits';
      bit.textContent = String(entry.bit);
      li.appendChild(bit);
      li.value = index + 1;
      logEl.appendChild(li);
    });
  }

  function render() {
    var analysis = PL.analyze(observations);
    renderProbes(analysis);
    renderSplit(analysis);
    renderStatus(analysis);
    renderTable(analysis);
    renderLog();
    runBtn.disabled = analysis.candidates.length <= 1 || !selected;
  }

  function clearCase() {
    observations = {};
    logEntries = [];
    lastReading = null;
    selected = PL.analyze(observations).recommended;
    judgeResultEl.textContent = 'Restart this challenge and get a computed deduction trace for a 30-second review.';
    judgeStepsEl.replaceChildren();
    judgeStepsEl.hidden = true;
    render();
  }

  function measureProbe(input) {
    var bit = PL.output(hiddenGate(), input);
    observations[input] = bit;
    logEntries.push({ input: input, bit: bit });
    lastReading = { input: input, bit: bit };
    var after = PL.analyze(observations);
    selected = after.recommended;
    return after;
  }

  judgeBtn.addEventListener('click', function () {
    clearCase();
    var analysis = PL.analyze(observations);
    var initialCount = analysis.candidates.length;
    while (analysis.recommended && logEntries.length < PL.inputs.length) {
      var input = analysis.recommended;
      var choice = choiceFor(analysis, input);
      var countBefore = analysis.candidates.length;
      analysis = measureProbe(input);
      var step = document.createElement('li');
      step.textContent = 'Probe ' + input + ' read ' + lastReading.bit + ', leaving ' +
        analysis.candidates.length + ' of ' + countBefore + ' candidates. Expected information gain ' +
        choice.gain.toFixed(2) + ' bits.';
      judgeStepsEl.appendChild(step);
    }
    render();
    var solved = analysis.candidates.length === 1 && analysis.candidates[0] === hiddenGate();
    judgeResultEl.textContent = (solved ? 'Identified ' + analysis.candidates[0] : 'No unique gate identified') +
      ' after ' + logEntries.length + ' probes. ' + initialCount + ' candidates reduced to ' +
      analysis.candidates.length + '. Readings are simulated, not hardware measurements.';
    judgeStepsEl.hidden = false;
  });

  radios.forEach(function (radio) {
    radio.addEventListener('change', function () {
      if (!radio.disabled) {
        selected = radio.value;
        render();
      }
    });
  });

  runBtn.addEventListener('click', function () {
    var hadFocus = document.activeElement === runBtn;
    var before = PL.analyze(observations);
    if (!selected || before.candidates.length <= 1) return;
    var after = measureProbe(selected);
    render();
    if (after.candidates.length <= 1 && hadFocus) nextBtn.focus();
  });

  nextBtn.addEventListener('click', function () {
    challengeIndex = (challengeIndex + 1) % ORDER.length;
    clearCase();
  });

  resetBtn.addEventListener('click', function () {
    clearCase();
  });

  clearCase();
})();
