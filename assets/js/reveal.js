const io=new IntersectionObserver((es)=>{es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));
document.querySelectorAll('[data-cv]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();alert('Placeholder — link your CV PDF here.')}));
document.querySelectorAll('[data-gh]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();alert('Placeholder — add your GitHub URL here.')}));
