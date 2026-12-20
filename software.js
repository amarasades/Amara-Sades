const $=id=>document.getElementById(id), reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* ---------- module thumbnails: animate on phones whenever they're on screen, on desktop only while hovered ---------- */
  (() => {
    const NS = "http://www.w3.org/2000/svg", mk2 = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };
    const f1 = n => n.toFixed(1);

    // r3mesher: a turning globe, 8 meridians and 7 parallels (twice the old count). the mesh breathes between "scan" and
    // "remeshed": while messy the lines drift off their even spacing, then they snap back into a clean quad grid.
    // QUAD % follows how clean it is
    const gB = document.querySelector(".globe-back"), gF = document.querySelector(".globe-front"), quad = document.querySelector(".quad"), dens = document.querySelector(".dens"),
      vert = document.querySelector(".g-vert"), lead = document.querySelector(".g-lead");
    const MER = 16, PAR = 7, tilt = .38, ct = Math.cos(tilt), st = Math.sin(tilt), R = 58, CX = 150, CY = 80;
    const jitL = Array.from({ length: MER }, (_, i) => Math.sin(i * 12.9898) * .32), jitP = Array.from({ length: PAR }, (_, i) => Math.sin(i * 78.233) * .16);
    const project = (lat, lon) => { const X = Math.cos(lat) * Math.sin(lon), Y = Math.sin(lat), Z = Math.cos(lat) * Math.cos(lon); return [CX + R * X, CY - R * (Y * ct - Z * st), Y * st + Z * ct]; };
    const line = pts => { let f = "", b = "", pf = null, pb = null;
      for (const [x, y, z] of pts) { if (z >= 0) { f += (pf ? " L" : " M") + f1(x) + " " + f1(y); pf = 1; pb = null; } else { b += (pb ? " L" : " M") + f1(x) + " " + f1(y); pb = 1; pf = null; } }
      return [f, b]; };
    const front = mk2("path", {}, gF), back = mk2("path", {}, gB);
    // snap cycle (seconds): rest, snap together, hold, fan back out with a little overshoot. parallels collapse onto the
    // equator, meridians onto one great circle; the meridians run 1.6 s behind the parallels so they never move in lockstep
    const CYC = 10, ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2, overshoot = x => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
    const spread = tt => { const u = ((tt % CYC) + CYC) % CYC;
      if (u < 3) return 1;                        // resting in place
      if (u < 3.6) return 1 - ease((u - 3) / .6);  // snap in
      if (u < 6.4) return 0;                      // hold, snapped
      if (u < 7.8) return overshoot((u - 6.4) / 1.4);  // fan out, overshoot, settle
      return 1; };
    const globe = t => {
      const sp = spread(t), sm = spread(t - 1.6), mess = 1 - Math.min(sp, sm);
      const rot = t * .35;
      let F = "", B = "";
      for (let i = 0; i < MER; i++) {
        const step = 2 * Math.PI / MER, lon = rot + i * step - (i % 2 ? step * (1 - sm) : 0), pts = [];   // full circles; sm = 0: every other one merges into its neighbour (density halves)
        for (let k = 0; k <= 36; k++) pts.push(project(-Math.PI / 2 + k * Math.PI / 36, lon));
        const [f, b] = line(pts); F += f; B += b;
      }
      for (let j = 0; j < PAR; j++) {
        const pstep = Math.PI / (PAR + 1), lat = -Math.PI / 2 + (j + 1) * pstep - (j % 2 ? pstep * (1 - sp) : 0), pts = [];   // sp = 0: every other parallel merges into its neighbour
        for (let k = 0; k <= 48; k++) pts.push(project(lat, rot * .0 + k * 2 * Math.PI / 48));
        const [f, b] = line(pts); F += f; B += b;
      }
      front.setAttribute("d", F); back.setAttribute("d", B);
      // the readout follows the mesh: 16 longitude segments × 8 latitude bands = 128 faces; each halving halves it
      const c01 = v => Math.min(1, Math.max(0, v)), faces = Math.round((8 + 8 * c01(sm)) * (4 + 4 * c01(sp)));
      quad.textContent = `FACES ${faces}`; dens.textContent = `DENSITY ${Math.round(faces / 128 * 100)}%`;
      // the marker rides a real vertex (22.5°N, a parallel that never merges away): the one furthest round to the right, front-facing
      let best = null;
      for (let i = 0; i < MER; i += (sm < .5 ? 2 : 1)) { const v = project(Math.PI / 8, rot + i * 2 * Math.PI / MER); if (v[2] > .15 && (!best || v[0] > best[0])) best = v; }
      if (best) { vert.setAttribute("cx", f1(best[0])); vert.setAttribute("cy", f1(best[1])); lead.setAttribute("x1", f1(best[0])); lead.setAttribute("y1", f1(best[1])); }
    };

    // sc3ne: sketch fans out to every stage, and every stage links to every other by an arc. the links draw themselves on
    // in sequence, a pulse travels each one, then they fade and the cycle starts again
    const plm = document.getElementById("viz-plm"), gC = plm.querySelector(".plm-curves"), gA = plm.querySelector(".plm-arcs"), gP = plm.querySelector(".plm-pulses"), ring = plm.querySelector(".plm-ring");
    const XS = [110, 180, 250];   // spec, sample, prod. the idea (top dot) feeds every one; each stage feeds the next
    const curves = [110, 180, 250].map((x, i) => mk2("path", { d: `M40 36 C 40 ${94 + i * 10}, ${x} ${74 - i * 10}, ${x} 112`, "stroke-opacity": i === 1 ? ".35" : ".55", "stroke-dasharray": "3 5" }, gC));
    const pairs = [[0, 1], [1, 2]];
    const arcs = pairs.map(([a, b]) => { const x0 = XS[a], x1 = XS[b], hgt = (x1 - x0) * .3;   // above the line, clear of the labels
      return mk2("path", { d: `M${x0} 112 C ${x0} ${112 - hgt}, ${x1} ${112 - hgt}, ${x1} 112`, "stroke-opacity": ".4", "pathLength": "100", "stroke-dasharray": "0 100" }, gA); });
    const pulses = arcs.map(() => mk2("circle", { r: "2.2", opacity: "0" }, gP));
    const plmDraw = t => {
      curves.forEach((c, i) => c.setAttribute("stroke-dashoffset", f1(-t * 14 * (1 + i * .25))));   // flowing down from the sketch
      const cyc = 7, u = (t % cyc) / cyc;
      arcs.forEach((p, i) => {
        const s0 = .1 + i * .3, grow = Math.min(1, Math.max(0, (u - s0) / .18)), fade = u > .85 ? 1 - (u - .85) / .15 : 1;
        p.setAttribute("stroke-dasharray", `${f1(grow * 100)} 100`); p.setAttribute("stroke-opacity", f1(.4 * fade));
        const L = p.getTotalLength(), pt = p.getPointAtLength(L * grow);
        pulses[i].setAttribute("cx", f1(pt.x)); pulses[i].setAttribute("cy", f1(pt.y)); pulses[i].setAttribute("opacity", grow > 0 && grow < 1 ? ".95" : "0");
      });
      // the ring grows out from behind the stage's dot each time it moves on (not just appearing)
      const st3 = u * 3, stage = Math.min(2, Math.floor(st3)), g2 = Math.min(1, (st3 - stage) / .22), eo = 1 - Math.pow(1 - g2, 3);
      ring.setAttribute("cx", XS[stage]); ring.setAttribute("r", f1(4 + 5 * eo)); ring.setAttribute("stroke-opacity", f1(.6 * Math.min(1, g2 * 2)));
    };

    // cad3t: a cabinet with its circuit board inside; the missing hinge plate (white dot) is drawn as a part and cut on
    // the CNC: the tool clears the pocket in passes, then runs the contour and drills the holes. the board's traces flow
    const cad = $("viz-cad"), cCut = cad.querySelector(".cad-cut"), cTool = cad.querySelector(".cad-tool"), cHoles = cad.querySelector(".cad-holes"),
      cPart = cad.querySelector(".cad-part"), cTrace = cad.querySelector(".cad-trace"), cExt = cad.querySelector(".cad-ext");
    const TP = [];   // toolpath: zig-zag raster inside the plate, then the contour
    for (let k = 0, y = 72; y <= 114; y += 6, k++) { TP.push(k % 2 ? [258, y] : [194, y]); TP.push(k % 2 ? [194, y] : [258, y]); }
    TP.push([188, 120], [188, 66], [264, 66], [264, 120], [188, 120]);
    const SEG = []; let TL = 0; for (let i = 1; i < TP.length; i++) { const l = Math.hypot(TP[i][0] - TP[i - 1][0], TP[i][1] - TP[i - 1][1]); SEG.push(l); TL += l; }
    const cadDraw = t => {
      cTrace.setAttribute("stroke-dashoffset", f1(-t * 10));
      const CYC = 8, u = ((t % CYC) + CYC) % CYC, p = Math.min(1, u / 5.2), fade = u > 7.2 ? 1 - (u - 7.2) / .8 : 1;
      let left = p * TL, d = `M${TP[0][0]} ${TP[0][1]}`, at = TP[0];
      for (let i = 1; i < TP.length && left > 0; i++) { const f = Math.min(1, left / SEG[i - 1]), a = TP[i - 1], b = TP[i];
        at = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; d += ` L${f1(at[0])} ${f1(at[1])}`; left -= SEG[i - 1]; }
      cCut.setAttribute("d", p > 0 ? d : ""); cCut.setAttribute("stroke-opacity", f1(.6 * fade));
      const drill = Math.min(1, Math.max(0, (u - 5.2) / .6));   // then the two holes
      cHoles.setAttribute("stroke-opacity", f1(.6 * Math.min(drill * 2, 1) * fade));
      cPart.setAttribute("stroke-opacity", f1(.3 + .3 * (u > 5.8 && u < 7.2 ? 1 : 0)));
      const tool = drill > 0 && drill < 1 ? (drill < .5 ? [203, 93] : [249, 93]) : at;
      cTool.setAttribute("cx", f1(tool[0])); cTool.setAttribute("cy", f1(tool[1])); cTool.setAttribute("opacity", p > 0 && u < 6 ? "1" : "0");
      cExt.textContent = u < 5.2 ? `CNC ${Math.round(p * 100)}%` : u < 5.8 ? "DRILL" : "SPARE CUT";
    };

    // 3ngine: one integrator, two budgets. a small render (a sphere on a floor, lit from the upper left) at 1 sample per
    // pixel plus the denoiser, then the denoiser goes off and the same estimator accumulates: the noise fades as 1/sqrt(spp)
    // while the knob runs along the log-scale budget, 1 to 4096, and lands on the reference, the same picture as the fast
    // one. ERR is the real RMS error of the cells on screen against the converged image (an illustration, not a benchmark)
    const eng = $("viz-eng"), ePx = eng.querySelector(".eng-px"), eKnob = eng.querySelector(".eng-knob"),
      eSpp = eng.querySelector(".eng-spp"), eDn = eng.querySelector(".eng-dn"), eErr = eng.querySelector(".eng-err");
    const EC = 27, ER = 15, ES = 8, EX = 16, EY = 12;   // the scene is defined on a 180 × 96 frame, sampled across the 216 × 120 tile
    const KY = x => 128 - 112 * x;   // the budget runs up the right side: 1 at the bottom, 4096 at the top (log)
    [0, 1 / 3, 2 / 3, 1].forEach(x => mk2("line", { x1: 248, y1: f1(KY(x)), x2: 256, y2: f1(KY(x)) }, eng.querySelector(".eng-ticks")));
    const T = new Float32Array(EC * ER), D = new Float32Array(EC * ER), G = new Float32Array(EC * ER), FF = new Float32Array(EC * ER);
    const Lx = -.5, Ly = -.62, Lz = .6, Ln = Math.hypot(Lx, Ly, Lz);
    for (let j = 0; j < ER; j++) for (let i = 0; i < EC; i++) {
      const px = (i + .5) * ES * 180 / 216, py = (j + .5) * ES * 96 / 120, dx = (px - 92) / 31, dy = (py - 50) / 31, r2 = dx * dx + dy * dy;
      let L;
      if (r2 < 1) { const nz = Math.sqrt(1 - r2), lam = Math.max(0, (dx * Lx + dy * Ly + nz * Lz) / Ln);
        L = .08 + .82 * lam + .35 * Math.pow(Math.max(0, lam), 24); }
      else if (py > 72) { const sx = (px - 110) / 38, sy = (py - 84) / 10, sh = Math.min(1, Math.sqrt(sx * sx + sy * sy));
        L = (.22 + .3 * (py - 72) / 24) * (.25 + .75 * sh * sh); }
      else L = .07 + .05 * (1 - py / 72);
      T[j * EC + i] = Math.min(1, L);
    }
    for (let j = 0; j < ER; j++) for (let i = 0; i < EC; i++) {   // what 1 spp + the denoiser gives back: the same image, slightly soft, faint blotches
      let a = 0, n = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const ii = i + u, jj = j + v; if (ii >= 0 && jj >= 0 && ii < EC && jj < ER) { const w = u || v ? 1 : 4; a += w * T[jj * EC + ii]; n += w; } }
      D[j * EC + i] = Math.max(0, a / n + .035 * Math.sin(i * .9 + j * 1.7) * Math.sin(i * .4 - j * 1.1));
    }
    let eSeed = 7;
    const eRnd = () => (eSeed = (eSeed * 16807) % 2147483647) / 2147483647;
    const reroll = () => { for (let k = 0; k < G.length; k++) { G[k] = Math.sqrt(-2 * Math.log(eRnd() + 1e-9)) * Math.cos(6.2832 * eRnd()); FF[k] = eRnd() < .04 ? 1.6 : 0; } };
    reroll();
    const cells = Array.from(T, (_, k) => mk2("rect", { x: EX + (k % EC) * ES, y: EY + Math.floor(k / EC) * ES, width: ES, height: ES, fill: "#fff" }, ePx));
    const shown = new Float32Array(EC * ER);
    let eCyc = -1, eLast = "";
    const engDraw = t => {
      const CYC = 12, c = Math.floor(t / CYC), u = t - c * CYC;
      if (c !== eCyc) { eCyc = c; if (c > 0) reroll(); }
      // x: knob position on the log budget (0 = 1 spp, 1 = 4096); den: how much of the image is the denoised one
      let x = 0, den = 1;
      if (u < 2) { x = 0; den = 1; }
      else if (u < 8.3) { x = Math.max(0, (u - 2.3) / 6); den = 0; }
      else if (u < 10.4) { x = 1; den = 0; }
      else { const k = Math.min(1, (u - 10.4) / 1.4), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; x = 1 - e; den = e; }
      const spp = Math.round(Math.pow(2, 12 * x)), sig = .5 / Math.sqrt(spp), ff = 1 / spp;
      let se = 0, sm = 0;
      for (let k = 0; k < T.length; k++) {
        const raw = Math.min(1, Math.max(0, T[k] + G[k] * sig * (.35 + T[k]) + FF[k] * ff));
        const v = den * D[k] + (1 - den) * raw; shown[k] = v; se += (v - T[k]) ** 2; sm += T[k];
      }
      for (let k = 0; k < T.length; k++) { const o = (Math.round(shown[k] * .92 * 40) / 40).toFixed(3); if (cells[k].__o !== o) { cells[k].__o = o; cells[k].setAttribute("fill-opacity", o); } }
      const err = Math.sqrt(se / T.length) * 100;
      eKnob.setAttribute("cy", f1(KY(x)));
      const lbl = `SPP ${spp}|${den > .5 ? "DENOISE ON" : "DENOISE OFF"}|ERR ${err < 1 ? err.toFixed(1) : Math.round(err)}%`;
      if (lbl !== eLast) { eLast = lbl; const [a, b, d] = lbl.split("|"); eSpp.textContent = a; eDn.textContent = b; eErr.textContent = d; }
    };

    // NOIS3: stacked slices of a simulated spectrum, newest at the front.
    const spectrum = $("viz-nois3");
    const slices = Array.from({length: 16}, (_,i) => mk2("path", {
      "stroke-opacity": .17 + i*.043, "stroke-width": i===15 ? 1.8 : .9
    },spectrum.querySelector(".slices")));
    const noiseDraw = t => {
      slices.forEach((path,i) => {
        const time=t-(15-i)*.112;
        let d="";
        for(let k=0;k<=100;k++){
          const x=k/100, peak=(c,w)=>Math.exp(-(((x-c)/w)**2));
          const envelope=peak(.29+.085*Math.sin(time*1.6),.105)*43+
            peak(.58+.06*Math.cos(time*2.1),.072)*27+peak(.79,.04)*12;
          const grain=1+.13*Math.cos(k*1.7-time*5)+.1*Math.sin(k*3.41+time*8);
          d+=(k?"L":"M")+f1(63-i*2.8+218*x)+" "+f1(69+i*4.1-envelope*grain);
        }
        path.setAttribute("d",d);
      });
    };

    // Four CYB3R Relic exports. Each row pairs the edges of a tapered stroke.
    const plate=$("viz-cyb3r"), ink=plate.querySelector(".cy-ink");
    const prints=[], pending=new Set();
    function loadPrint(id){
      if(prints[id] || pending.has(id)) return;
      pending.add(id);
      fetch("sigils/"+id+".json").then(r=>{
        if(!r.ok) throw Error(r.status);
        return r.json();
      }).then(({strokes,finish})=>{
        const lines=strokes.map(row=>{
          const edges=row.match(/-?\d+ -?\d+/g);
          return [edges.filter((_,k)=>!(k%2)),edges.filter((_,k)=>k%2).reverse()];
        });
        prints[id]={lines,finish};
        if(id===0 && !ink.hasAttribute("d")) paint(0,1);
      }).catch(()=>setTimeout(()=>pending.delete(id),10000));
    }
    let previous="";
    function paint(id,amount){
      const key=id+":"+amount;
      if(previous===key || !prints[id]) return;
      previous=key;
      const {lines,finish}=prints[id];
      let d="";
      lines.forEach(([a,b],i)=>{
        const n=Math.floor(a.length*Math.min(1,1.6*amount-.6*i/lines.length));
        if(n>=2) d+="M"+a.slice(0,n).join(" ")+" "+b.slice(-n).join(" ")+"Z";
      });
      ink.setAttribute("d",d+(amount>=.9?finish:""));
    }
    // Hold the finished print, retract to the roots, then grow the next one.
    function sigilDraw(t){
      const phase=(t+2.6)%3.6, id=Math.floor((t+2.6)/3.6)%4;
      loadPrint(id);
      if(t>0) loadPrint((id+1)%4);
      if(!prints[id]) return;
      const u=Math.min(1,phase/1.1,(3.6-phase)/.65);
      paint(id,!prints[(id+1)%4] && phase>2.95 ? 1 : 1-Math.pow(1-Math.round(u*32)/32,3));
    }

    const cards = [
      { el: spectrum.closest(".mod"), draw: noiseDraw },
      { el: plate.closest(".mod"), draw: sigilDraw },
      { el: plm.closest(".mod"), draw: plmDraw },
      { el: eng.closest(".mod"), draw: engDraw },
      { el: cad.closest(".mod"), draw: cadDraw },
      { el: document.querySelector(".globe-front").closest(".mod"), draw: globe },

    ];
    const hoverable = matchMedia("(hover: hover)").matches;
    let frame=0, last=0;
    function tick(now){
      frame=0;
      const dt=Math.min(.06,(now-last)/1000);
      if(now-last>=32){
        last=now;
        cards.forEach(c=>{ if(c.on) c.draw(c.t+=dt); });
      }
      if(cards.some(c=>c.on)) frame=requestAnimationFrame(tick);
    }
    function sync(c){
      c.on=!reduce && c.visible && (!hoverable || c.hover || c.focus);
      if(!c.on && c.draw===sigilDraw) paint(Math.floor((c.t+2.6)/3.6)%4,1);
      if(c.on && !frame) frame=requestAnimationFrame(tick);
    }
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const c=cards.find(item=>item.el===entry.target);
        c.visible=entry.isIntersecting;
        sync(c);
      }
    });
    cards.forEach(c=>{
      c.t=0;
      c.draw(0);
      observer.observe(c.el);
      for(const [event,key,active] of [["pointerenter","hover",true],["pointerleave","hover",false],["focus","focus",true],["blur","focus",false]]){
        c.el.addEventListener(event,()=>{c[key]=active;sync(c)});
      }
    });
  })();
