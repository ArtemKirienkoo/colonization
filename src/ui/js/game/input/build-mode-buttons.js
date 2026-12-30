document.querySelectorAll('.build-btn').forEach(b=>{
    b.addEventListener('click',()=>{
        audioManager.playBuildSound();
        // Повторний клік по активній кнопці знімає вибір (toggle-режим)
        if(b.classList.contains('active')){
            setBuildMode('none');
        }else{
            setBuildMode(b.dataset.mode);
        }
    });
});
