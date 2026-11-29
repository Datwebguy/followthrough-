// Shows a short note when a page takes a while, which happens right after the app was asleep.
(function () {
  var note = document.getElementById('waking');
  if (!note) return;
  var timer;
  function arm() { timer = setTimeout(function () { note.hidden = false; }, 1200); }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (a && a.origin === location.origin && !a.target && !e.defaultPrevented) arm();
  });
  document.addEventListener('submit', function (e) {
    if (e.defaultPrevented) return;
    // A form can say what it is doing, such as reading a description. That note shows at once.
    var wait = e.target.getAttribute && e.target.getAttribute('data-wait');
    if (wait) { note.textContent = wait; note.hidden = false; return; }
    arm();
  });
  window.addEventListener('pageshow', function () { clearTimeout(timer); note.hidden = true; });
})();
