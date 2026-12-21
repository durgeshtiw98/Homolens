import AppNav from '../landing/AppNav';
import '../landing/landing.css';
import '../landing/app.css';
import './mri.css';

export default function MriResearchPage() {
  return <div className="lx mri-page">
    <AppNav />
    <main className="mri-main">
      <header className="mri-hero">
        <span className="lx-eyebrow">IMAGING RESEARCH <span> / </span> WORK IN PROGRESS</span>
        <h1>See the brain<br /><span>from another angle.</span></h1>
        <p>We’re exploring a way to view MRI and fMRI scans in 3D. Start with an interactive reference brain and learn what this research could make possible.</p>
        <span className="mri-status"><span aria-hidden="true" /> Early prototype</span>
      </header>

      <section className="mri-demo" aria-labelledby="mri-demo-title">
        <div className="mri-section-head"><div><span className="lx-eyebrow">EXPLORE THE PROTOTYPE</span><h2 id="mri-demo-title">A closer look at an MRI.</h2></div><span className="mri-chip">Public reference data</span></div>
        <p>This is an anatomical brain template made from public research data, not your scan. Drag to rotate the 3D view and use the sliders to move through three slice directions.</p>
        <p className="mri-note">Research and education only. This is not a medical scan reader or a diagnostic tool.</p>
        <details className="mri-viewer"><summary className="mri-button">Open 3D viewer <span aria-hidden="true">↗</span></summary><p>The viewer may take a moment to load. <a href="/mri-prototype/index.html" target="_blank" rel="noopener noreferrer">Open it in a separate tab</a> if needed.</p><iframe className="mri-frame" src="/mri-prototype/index.html" title="Interactive public MRI reference brain" loading="lazy" /></details>
        <p className="mri-note">The interactive 3D view requires WebGL. If the 3D view is unavailable, the page also has MRI slice controls.</p>
      </section>

      <section className="mri-explain" aria-labelledby="mri-explain-title"><span className="lx-eyebrow">UNDERSTANDING THE IMAGES</span><h2 id="mri-explain-title">What are you looking at?</h2>
        <div className="mri-grid">
          <article><span className="mri-number">01 / STRUCTURE</span><h3>MRI: the anatomy</h3><p>Structural MRI captures a series of images that can be viewed together as a 3D volume. The slices show the brain from different directions; they are different views of the same reference image.</p></article>
          <article><span className="mri-number">02 / ACTIVITY</span><h3>fMRI: changes over time</h3><p>Functional MRI records changes in blood-oxygen-related signals over time. Researchers process these signals to study patterns associated with activity; they do not directly measure thoughts.</p></article>
          <article><span className="mri-number">03 / THE NEXT STEP</span><h3>Putting them together</h3><p>A future version could show a processed fMRI map over an anatomical scan when the images have been properly aligned. The colors would represent an analysis result, not a diagnosis.</p></article>
        </div>
      </section>
      <section className="mri-roadmap"><div><span className="lx-eyebrow">WHAT TO EXPECT</span><h2>We’re building this carefully.</h2><p>Today you can explore the public MRI template. Personal scan uploads, fMRI time-series viewing, and activation overlays are not available yet. Processing and privacy choices still need to be designed and verified.</p></div><div className="mri-roadmap-list"><p><strong>Available now</strong><span>3D reference volume and slice controls</span></p><p><strong>Being explored</strong><span>MRI uploads and fMRI overlays</span></p><p><strong>Purpose</strong><span>Research and education</span></p></div></section>
    </main>
  </div>;
}
