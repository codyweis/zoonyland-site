// Picture viewer for the gallery, and the year in the footer.
(function () {
  var year = document.querySelector('[data-year]');
  if (year) year.textContent = String(new Date().getFullYear());

  var box = document.querySelector('.lightbox');
  var shots = Array.prototype.slice.call(document.querySelectorAll('.shot'));
  if (!box || !shots.length || typeof box.showModal !== 'function') return;

  var img = box.querySelector('img');
  var caption = box.querySelector('.lightbox__caption');
  var index = 0;

  function show(i) {
    index = (i + shots.length) % shots.length;
    var shot = shots[index];
    var button = shot.querySelector('button');
    var thumb = shot.querySelector('img');
    img.src = button.getAttribute('data-full');
    img.alt = thumb.alt;
    caption.textContent = shot.querySelector('span').textContent;
  }

  shots.forEach(function (shot, i) {
    shot.querySelector('button').addEventListener('click', function () {
      show(i);
      box.showModal();
    });
  });

  box.querySelector('.lightbox__close').addEventListener('click', function () { box.close(); });
  box.querySelector('.lightbox__prev').addEventListener('click', function () { show(index - 1); });
  box.querySelector('.lightbox__next').addEventListener('click', function () { show(index + 1); });
  box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') show(index - 1);
    if (e.key === 'ArrowRight') show(index + 1);
  });
})();
