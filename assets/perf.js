// 自适应降载：帧率过低时关闭环境装饰动画，其余动画保持不变。
(function () {
  if (window.__infinityPerf) return;
  window.__infinityPerf = true;

  var root = document.documentElement;
  var frames = 0;
  var last = performance.now();
  var lowStrikes = 0;
  var running = true;

  function setLow(flag) {
    if (flag) root.dataset.perf = 'low';
    else if (root.dataset.perf === 'low') delete root.dataset.perf;
  }

  function tick(now) {
    if (!running) return;
    frames += 1;
    var elapsed = now - last;
    if (elapsed >= 1000) {
      var fps = (frames * 1000) / elapsed;
      frames = 0;
      last = now;
      if (fps < 26) lowStrikes += 1;
      else lowStrikes = Math.max(0, lowStrikes - 1);
      if (lowStrikes >= 2) setLow(true);
      else if (lowStrikes === 0) setLow(false);
    }
    requestAnimationFrame(tick);
  }

  document.addEventListener('visibilitychange', function () {
    running = !document.hidden;
    if (root.dataset.perf) root.dataset.perf = document.hidden ? 'hidden' : root.dataset.perf === 'hidden' ? '' : root.dataset.perf;
    if (!root.dataset.perf) delete root.dataset.perf;
    if (running) {
      last = performance.now();
      frames = 0;
      requestAnimationFrame(tick);
    }
  });

  requestAnimationFrame(tick);
})();
