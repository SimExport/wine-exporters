
(function(){
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var IO = 'IntersectionObserver' in window;

  /* menu mobile */
  var bg=document.getElementById('burger'),mm=document.getElementById('mobile-menu');
  if(bg&&mm){bg.addEventListener('click',function(){var o=mm.hidden;mm.hidden=!o;bg.setAttribute('aria-expanded',String(o));});}

  /* compteurs à rouleaux : valeur finale au repos, défilement depuis 0 à l'entrée dans l'écran */
  var ODO_H=1.05;
  function makeOdo(el){
    var txt=el.textContent; el.setAttribute('aria-label',txt); el.textContent=''; el.classList.add('odo');
    for(var i=0;i<txt.length;i++){var ch=txt[i];
      if(/\d/.test(ch)){var d=document.createElement('span');d.className='odo-d';d.setAttribute('aria-hidden','true');
        var s=document.createElement('span');s.className='odo-s';s.dataset.v=ch;var h='';for(var r=0;r<3;r++)for(var n=0;n<10;n++)h+='<span>'+n+'</span>';
        s.innerHTML=h;s.style.transform='translateY(-'+((20+ +ch)*ODO_H)+'em)';d.appendChild(s);el.appendChild(d);}
      else{var c=document.createElement('span');c.className='odo-c';c.setAttribute('aria-hidden','true');c.textContent=ch;el.appendChild(c);}}
  }
  function roll(el,delay){ if(reduce)return; var cols=el.querySelectorAll('.odo-s');
    [].forEach.call(cols,function(s){s.style.transition='none';s.style.transform='translateY(0)';}); void el.offsetWidth;
    setTimeout(function(){[].forEach.call(cols,function(s,i){s.style.transition='transform '+(1.3+i*.22)+'s cubic-bezier(.15,.85,.25,1)';s.style.transform='translateY(-'+((20+ +s.dataset.v)*ODO_H)+'em)';});},delay||0); }
  var odos=[].slice.call(document.querySelectorAll('[data-odo]')); odos.forEach(makeOdo);
  if(!reduce&&IO){var oio=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){roll(e.target);oio.unobserve(e.target);}});},{threshold:.6});
    odos.forEach(function(el){if(!el.closest('.mock'))oio.observe(el);});}

  /* apparitions */
  if(!reduce&&IO){var rio=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');rio.unobserve(e.target);}});},{threshold:.2});
    document.querySelectorAll('.rv').forEach(function(el,i){if(el.getBoundingClientRect().top>innerHeight*.9){el.classList.add('armed');el.style.transitionDelay=((i%3)*.08)+'s';rio.observe(el);}});}

  /* écrans animés */
  function typeInto(el,delay,speed){var full=el.dataset.text;el.textContent='';var k=0;return setTimeout(function tick(){el.textContent=full.slice(0,++k);if(k<full.length)setTimeout(tick,speed);},delay);}
  function play(m){ if(reduce||!m)return; (m._t||[]).forEach(clearTimeout); m._t=[]; var T=function(f,ms){m._t.push(setTimeout(f,ms));};
    m.classList.remove('play'); void m.offsetWidth; m.classList.add('play'); var a=m.dataset.anim;
    if(a==='base'){var ty=m.querySelector('.typed'); if(ty) m._t.push(typeInto(ty,250,38));}
    if(a==='cible'){[].forEach.call(m.querySelectorAll('[data-odo]'),function(o,i){roll(o,950+i*120);});}
    if(a==='prosp'){var b=m.querySelector('.prep'),t2=m.querySelector('.typed2'); if(b){b.classList.remove('click','done');b.textContent='Préparer mon email';
      T(function(){b.classList.add('click');},900); T(function(){b.classList.remove('click');b.textContent='Email prêt';},1100); T(function(){b.classList.add('done');b.textContent='Contacté ✓';},3600);}
      if(t2){t2.textContent='';T(function(){typeInto(t2,0,28);},1450);} }
    if(a==='suivi'){var mv=m.querySelector('.mover'),cols=m.querySelectorAll('.kb .col'); if(mv&&cols.length===4){mv.classList.remove('hl');mv.style.transition='none';mv.style.transform='';
      if(mv.parentNode!==cols[2])cols[2].appendChild(mv); T(function(){mv.classList.add('hl');},1200);
      T(function(){var r1=mv.getBoundingClientRect();cols[3].insertBefore(mv,cols[3].children[1]||null);var r2=mv.getBoundingClientRect();
        mv.style.transform='translate('+(r1.left-r2.left)+'px,'+(r1.top-r2.top)+'px)';void mv.offsetWidth;mv.style.transition='transform .7s cubic-bezier(.2,.7,.2,1)';mv.style.transform='';},1800);}}
  }
  document.querySelectorAll('.mock[data-anim]').forEach(function(m){
    [].forEach.call(m.querySelectorAll('.mb > *, .kb .cd'),function(r,i){r.setAttribute('data-i','');r.style.setProperty('--i',i);});
    if(m.dataset.anim==='cible')[].forEach.call(m.querySelectorAll('.row'),function(r){r.style.setProperty('--d','.9s');});
  });
  if(!reduce&&IO){var mio=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)play(e.target);});},{threshold:.5});
    document.querySelectorAll('.mock[data-anim]').forEach(function(m){mio.observe(m);});}

  /* fil de demandes d'acheteurs */
  var feed=document.getElementById('feed');
  if(feed&&!reduce)setInterval(function(){var last=feed.lastElementChild;feed.insertBefore(last,feed.firstElementChild);
    [].forEach.call(feed.children,function(c,i){c.classList.toggle('new',i===0);c.classList.remove('enter');});void last.offsetWidth;last.classList.add('enter');},3200);

  /* toasts */
  var mq=document.getElementById('marq'); if(mq){var T2=['Santé','Prost','Kanpai','Skål','Cheers','Salud','Na zdrowie','Proost','Salute','Saúde','Kippis','Terviseks','Gānbēi'],h2='';
    for(var k=0;k<2;k++)T2.forEach(function(w){h2+='<span>'+w+' ·</span>';}); mq.innerHTML=h2;}

  /* bandeau des domaines abonnés */
  var us=document.getElementById('ustrip'); if(us&&window.WE_USERS){var STY=['w1','w2','w3'],uh='';
    for(var r2=0;r2<2;r2++)window.WE_USERS.forEach(function(u,i){uh+='<div class="lg"'+(r2?' aria-hidden="true"':'')+'><div><span class="'+STY[i%3]+'">'+u[0].replace(/&/g,'&amp;')+'</span>'+(u[1]?'<small>'+u[1]+'</small>':'')+'</div></div>';});
    us.innerHTML=uh;}

  /* frise qui se remplit */
  var tl=document.querySelector('.tl'),fill=document.querySelector('.tl-fill');
  if(tl&&fill){var steps=[].slice.call(tl.querySelectorAll('.tl-step'));
    function tlUpd(){var r=tl.getBoundingClientRect(),mid=innerHeight*.55,h=Math.max(0,Math.min(r.height,mid-r.top));fill.style.height=h+'px';
      steps.forEach(function(s){s.classList.toggle('on',s.getBoundingClientRect().top<mid);});}
    addEventListener('scroll',tlUpd,{passive:true});addEventListener('resize',tlUpd);tlUpd();}

  /* barre de lecture + sommaire actif */
  var pr=document.querySelector('.read-progress'),art=document.querySelector('.art');
  if(pr&&art){var heads=[].slice.call(art.querySelectorAll('h2[id]')),links={};
    document.querySelectorAll('.toc a').forEach(function(a){links[a.getAttribute('href').slice(1)]=a;});
    function rd(){var r=art.getBoundingClientRect(),p=Math.max(0,Math.min(1,(innerHeight*.3-r.top)/(r.height-innerHeight*.5)));pr.style.width=(p*100)+'%';
      var cur=null;heads.forEach(function(h){if(h.getBoundingClientRect().top<140)cur=h.id;});
      Object.keys(links).forEach(function(k){links[k].classList.toggle('on',k===cur);});}
    addEventListener('scroll',rd,{passive:true});rd();}
})();
