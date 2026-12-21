import AppNav from '../landing/AppNav';
import '../landing/landing.css';
import '../landing/app.css';
import '../mri/mri.css';

export default function CtResearchPage() {
  return <div className="lx mri-page"><AppNav /><main className="mri-main">
    <header className="mri-hero"><span className="lx-eyebrow">IMAGING RESEARCH <span> / </span> WORK IN PROGRESS</span><h1>A closer look<br /><span>inside the chest.</span></h1><p>Explore a public chest CT as an interactive 3D volume and a series of slices. This early prototype is for research and education.</p><span className="mri-status"><span aria-hidden="true" /> Early prototype</span></header>
    <section className="mri-demo"><div className="mri-section-head"><div><span className="lx-eyebrow">EXPLORE THE PROTOTYPE</span><h2>See a CT in three dimensions.</h2></div><span className="mri-chip">Public research sample</span></div>
      <p>This sample is a real, public CT scan from the TotalSegmentator dataset. Rotate the 3D view and use the sliders to look through the scan from different directions.</p><p className="mri-note">Not a patient report or a diagnostic tool. This CT was not reconstructed from an X-ray.</p>
      <details className="mri-viewer"><summary className="mri-button">Open 3D CT viewer <span aria-hidden="true">↗</span></summary><p>The viewer may take a moment to load. <a href="/ct-prototype/index.html" target="_blank" rel="noopener noreferrer">Open it in a separate tab</a> if needed.</p><iframe className="mri-frame" src="/ct-prototype/index.html" title="Interactive public chest CT reference scan" loading="lazy" /></details>
      <p className="mri-note">The 3D view requires WebGL. The viewer also includes CT slice controls.</p>
    </section>
    <section className="mri-explain"><span className="lx-eyebrow">UNDERSTANDING THE IMAGES</span><h2>What are you looking at?</h2><div className="mri-grid">
      <article><span className="mri-number">01 / THE VOLUME</span><h3>A CT scan in 3D</h3><p>A CT is made of many cross-sectional images. The 3D view combines their image values to show parts of the chest; its appearance depends on the display settings.</p></article>
      <article><span className="mri-number">02 / THE SLICES</span><h3>Three directions</h3><p>Sagittal, coronal and axial slices show the same scan from the side, front and top. Move a slider to explore different positions.</p></article>
      <article><span className="mri-number">03 / THE RESEARCH</span><h3>What comes next</h3><p>We’re studying whether models can reconstruct a volume from X-rays. That work is separate from this real CT sample and has not been validated.</p></article>
    </div></section>
    <section className="mri-roadmap"><div><span className="lx-eyebrow">WHAT TO EXPECT</span><h2>A research prototype.</h2><p>Today you can explore one public reference scan. Personal CT uploads, diagnostic analysis and X-ray-to-CT reconstruction are not available in this viewer.</p></div><div className="mri-roadmap-list"><p><strong>Available now</strong><span>Reference CT volume and slice controls</span></p><p><strong>Being explored</strong><span>Additional imaging workflows</span></p><p><strong>Purpose</strong><span>Research and education</span></p></div></section>
    <p style={{color:'#a5acb6',fontSize:'14px',marginTop:'28px'}}>Sample: Jakob Wasserthal, <a href="https://doi.org/10.5281/zenodo.10047263">Small subset of TotalSegmentator Dataset</a>, subject s0357, CC BY 4.0. Downsampled and windowed for display.</p>
  </main></div>;
}
