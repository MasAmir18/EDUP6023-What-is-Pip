(() => {
  const dialog = document.getElementById('studentReward');
  const card = dialog.querySelector('.reward-card');
  const name = document.getElementById('rewardStudentName');
  const className = document.getElementById('rewardStudentClass');
  const sparks = dialog.querySelector('.reward-sparks');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const arrival = 580;
  const hold = 3000;
  const fade = 460;

  for (let i = 0; i < 35; i++) {
    const spark = document.createElement('i');
    const angle = i * 2.399963;
    const distance = 16 + (i * 11 % 38);
    spark.style.setProperty('--dx', `${Math.cos(angle) * distance}vmin`);
    spark.style.setProperty('--dy', `${Math.sin(angle) * distance}vmin`);
    spark.style.setProperty('--size', `${2 + i * 7 % 5}px`);
    spark.style.setProperty('--delay', `${i * 41 % 410}ms`);
    spark.style.setProperty('--life', `${1150 + i * 97 % 1350}ms`);
    sparks.append(spark);
  }

  dialog.addEventListener('cancel', event => event.preventDefault());

  window.playPipReward = (student, enterCourse) => {
    dialog.dataset.phase = 'arrival';
    dialog.showModal();

    function reveal() {
      name.textContent = student.name;
      className.textContent = student.className;
      card.hidden = false;
      dialog.dataset.phase = 'reveal';
      setTimeout(() => {
        dialog.dataset.phase = 'fade';
        setTimeout(() => {
          dialog.close();
          card.hidden = true;
          name.textContent = '';
          className.textContent = '';
          delete dialog.dataset.phase;
        }, reduceMotion.matches ? 0 : fade);
        enterCourse();
      }, hold);
    }

    if (reduceMotion.matches) reveal();
    else setTimeout(reveal, arrival);
  };
})();
