import type { Metadata } from "next";
import styles from "./glass-preview.module.css";

export const metadata: Metadata = {
  title: "Glassmorphism concept preview",
  description: "An exploratory glassmorphism direction for the YaarLink public website.",
  robots: { index: false, follow: false },
};

function Arrow() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Sparkle() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m12 2 1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z" fill="currentColor" /></svg>;
}
function BrandMark() {
  return <span className={styles.brandMark} aria-hidden="true"><span /><span /></span>;
}
function Avatar({ initials, tone }: { initials: string; tone: string }) {
  return <span className={styles.avatar} data-tone={tone}>{initials}</span>;
}

const examples = [
  { type: "FOOD & HOSPITALITY", title: "A neighbourhood café wants to be discovered", detail: "Short-form video · Local reach · Hindi / English", budget: "₹5k–₹10k", tone: "orange", initials: "CC" },
  { type: "FASHION & LIFESTYLE", title: "A growing label is launching its next collection", detail: "Reels + Stories · Product storytelling", budget: "₹8k–₹15k", tone: "green", initials: "ST" },
  { type: "MUSIC & CULTURE", title: "An independent artist is building an audience", detail: "Creator collaboration · Community-first", budget: "Flexible", tone: "yellow", initials: "SA" },
];

export default function GlassPreviewPage() {
  return (
    <div className={styles.preview}>
      <div className={styles.ambient} aria-hidden="true"><span className={styles.glowOne} /><span className={styles.glowTwo} /><span className={styles.glowThree} /></div>
      <div className={styles.previewNotice}>
        <span className={styles.noticeDot} /> DESIGN EXPLORATION <span className={styles.noticeDivider}>/</span> GLASSMORPHISM CONCEPT
        <a href="/">Back to current website <Arrow /></a>
      </div>

      <header className={styles.header}>
        <a className={styles.wordmark} href="#top" aria-label="YaarLink home"><BrandMark /><span>yaar<span>link</span></span></a>
        <nav className={styles.nav} aria-label="Main navigation">
          <a href="#how-it-works">How it works</a><a href="#for-everyone">Who it’s for</a><a href="#opportunities">Opportunities</a>
        </nav>
        <div className={styles.headerActions}><a className={styles.loginLink} href="#get-started">Log in</a><a className={styles.headerButton} href="#get-started">Get started <Arrow /></a></div>
      </header>

      <main id="top">
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <div className={styles.eyebrow}><Sparkle /> BUILT FOR REAL CONNECTIONS</div>
            <h1>Good people.<br /><em>Great</em> collaborations.<br />Real growth.</h1>
            <p className={styles.heroText}>YaarLink brings brands and creators together to make collaborations feel simpler, more thoughtful and more human.</p>
            <div className={styles.heroActions}><a className={styles.primaryButton} href="#get-started">Find your next connection <Arrow /></a><a className={styles.textButton} href="#how-it-works">See how it works <span>↓</span></a></div>
            <div className={styles.heroFootnote}>
              <span className={styles.avatarStack}><Avatar initials="B" tone="orange" /><Avatar initials="C" tone="green" /><Avatar initials="Y" tone="yellow" /></span>
              <span>For local businesses, growing brands<br />and creators at every stage.</span>
            </div>
          </div>

          <div className={styles.heroVisual}>
            <div className={styles.orbit + " " + styles.orbitOne} /><div className={styles.orbit + " " + styles.orbitTwo} />
            <div className={styles.floatingTag}><span className={styles.tagIcon}>✳</span> Better together</div>
            <div className={styles.glass + " " + styles.matchCard}>
              <div className={styles.cardTopline}><span className={styles.cardKicker}>A Y A A R L I N K  M A T C H</span><span className={styles.liveBadge}><i /> SAMPLE</span></div>
              <div className={styles.matchHeading}><div><span className={styles.miniLabel}>YOUR NEXT COLLABORATION</span><h2>Let’s make<br />something matter.</h2></div><span className={styles.sparkBadge}><Sparkle /></span></div>
              <div className={styles.matchDivider} />
              <div className={styles.briefRow}><div className={styles.briefIcon}>B</div><div className={styles.briefText}><strong>Brand brief</strong><span>Independent café · Chandigarh</span></div><span className={styles.briefStatus}>Open</span></div>
              <div className={styles.matchBar}><span /></div>
              <div className={styles.matchMeta}><span>Looking for local storytellers</span><strong>01 / 03</strong></div>
              <div className={styles.creatorPreview}>
                <div className={styles.creatorInfo}><span className={styles.creatorAvatars}><Avatar initials="A" tone="orange" /><Avatar initials="R" tone="green" /><Avatar initials="M" tone="yellow" /></span><span><strong>Creators who get your vibe</strong><small>Thoughtful matches, not endless scrolling.</small></span></div>
                <span className={styles.roundArrow}><Arrow /></span>
              </div>
              <p className={styles.sampleNote}>Illustrative sample — not a live campaign or real match.</p>
            </div>
            <div className={styles.glass + " " + styles.floatingNote}><span className={styles.noteIcon}>↗</span><span><strong>Local roots.</strong><small>Wider possibilities.</small></span></div>
            <div className={styles.smallGlassDot} />
          </div>
        </section>

        <section className={styles.valueStrip} aria-label="YaarLink principles"><span>MADE FOR REAL PEOPLE</span><i /><span>BUILT AROUND TRUST</span><i /><span>OPEN TO EVERY SCALE</span><i /><span>ROOTED IN INDIA</span></section>

        <section className={styles.introSection} id="for-everyone">
          <div className={styles.sectionHeading}><span className={styles.eyebrow}>ONE PLATFORM, TWO SIDES</span><h2>Growth works better<br /><em>when it’s shared.</em></h2></div>
          <p className={styles.sectionLead}>Whether you’re building a brand or building your community, the right collaboration can open a new door.</p>
        </section>

        <section className={styles.audienceGrid}>
          <article className={styles.glass + " " + styles.audienceCard + " " + styles.brandCard}>
            <div className={styles.audienceTop}><span className={styles.audienceIcon}>B</span><span className={styles.cardKicker}>FOR BRANDS & BUSINESSES</span></div>
            <div className={styles.audienceBody}><h3>Give your brand<br />a bigger voice.</h3><p>Find creators who understand your audience, your area and what makes your business different.</p><a href="#get-started" className={styles.cardLink}>Find the right creators <Arrow /></a></div>
            <div className={styles.brandIllustration} aria-hidden="true"><div className={styles.brandTile}><span>THE</span><strong>local<br />story.</strong><i>✳</i></div><div className={styles.brandMiniTag}>Your next chapter ↗</div></div>
          </article>
          <article className={styles.glass + " " + styles.audienceCard + " " + styles.creatorCard}>
            <div className={styles.audienceTop}><span className={styles.audienceIcon}>C</span><span className={styles.cardKicker}>FOR CREATORS & COMMUNITIES</span></div>
            <div className={styles.audienceBody}><h3>Turn your creativity<br />into opportunity.</h3><p>Discover brand collaborations that respect your style, your voice and the community you’ve built.</p><a href="#get-started" className={styles.cardLink}>Explore opportunities <Arrow /></a></div>
            <div className={styles.creatorIllustration} aria-hidden="true"><span className={styles.creatorOrb}>Y</span><span className={styles.creatorOrbitLabel}>MAKE IT YOURS</span><span className={styles.creatorOrbitSmall}>✳</span></div>
          </article>
        </section>

        <section className={styles.howSection} id="how-it-works">
          <div className={styles.howIntro}><span className={styles.eyebrow}>LESS FRICTION. MORE CONNECTION.</span><h2>From “hello”<br />to <em>let’s do this.</em></h2><p>A clearer path from the first idea to a collaboration that feels right.</p></div>
          <div className={styles.steps}>
            <article className={styles.glass + " " + styles.stepCard}><span className={styles.stepNumber}>01</span><span className={styles.stepIcon}>⌕</span><h3>Share what you’re looking for</h3><p>Tell us about your brand, your content or the kind of partnership you have in mind.</p><span className={styles.stepFoot}>START WITH THE BASICS</span></article>
            <article className={styles.glass + " " + styles.stepCard}><span className={styles.stepNumber}>02</span><span className={styles.stepIcon}>⌘</span><h3>Discover a thoughtful fit</h3><p>Explore relevant opportunities and connections without the noise of an open directory.</p><span className={styles.stepFoot}>QUALITY OVER QUANTITY</span></article>
            <article className={styles.glass + " " + styles.stepCard}><span className={styles.stepNumber}>03</span><span className={styles.stepIcon}>↗</span><h3>Make something together</h3><p>Take the conversation forward, agree on the details and build something worth sharing.</p><span className={styles.stepFoot}>GROW THROUGH COLLABORATION</span></article>
          </div>
        </section>

        <section className={styles.opportunitiesSection} id="opportunities">
          <div className={styles.opportunityHeading}><div><span className={styles.eyebrow}>A FEW WAYS TO COLLABORATE</span><h2>Every good story<br />starts <em>somewhere.</em></h2></div><p>Different goals. Different communities. One place to start a conversation.</p></div>
          <div className={styles.opportunityGrid}>
            {examples.map((item) => <article className={styles.glass + " " + styles.opportunityCard} key={item.title}>
              <div className={styles.opportunityTop}><span className={styles.opportunitySymbol} data-tone={item.tone}>{item.initials}</span><span className={styles.cardKicker}>{item.type}</span><span className={styles.samplePill}>SAMPLE</span></div>
              <h3>{item.title}</h3><p>{item.detail}</p><div className={styles.opportunityBottom}><span>Illustrative budget</span><strong>{item.budget}</strong></div>
            </article>)}
          </div>
          <p className={styles.disclaimer}>These are illustrative examples created for this design preview. They are not live listings.</p>
        </section>

        <section className={styles.matchSection}>
          <div className={styles.matchStatement}><span className={styles.eyebrow}>A MORE PERSONAL WAY TO DISCOVER</span><h2>Not another endless list.<br /><em>A better kind of match.</em></h2><p>YaarLink is designed around relevant introductions and private recommendations — so the focus stays on fit, not follower counts alone.</p><a className={styles.primaryButton} href="#get-started">Find your people <Arrow /></a></div>
          <div className={styles.glass + " " + styles.recommendationCard}>
            <div className={styles.recommendationHeader}><span className={styles.cardKicker}>A MORE THOUGHTFUL DISCOVERY</span><span className={styles.recommendationBadge}>✳</span></div>
            <div className={styles.recommendationTitle}>Made around<br /><em>what matters.</em></div>
            <div className={styles.recommendationItem}><span className={styles.recommendationIcon}>01</span><span><strong>Relevant audience</strong><small>People who connect with your world.</small></span><span className={styles.check}>✓</span></div>
            <div className={styles.recommendationItem}><span className={styles.recommendationIcon}>02</span><span><strong>Shared values</strong><small>A collaboration that feels authentic.</small></span><span className={styles.check}>✓</span></div>
            <div className={styles.recommendationItem}><span className={styles.recommendationIcon}>03</span><span><strong>Clear expectations</strong><small>Better conversations from the start.</small></span><span className={styles.check}>✓</span></div>
            <div className={styles.recommendationFooter}>GOOD FIT, GOOD ENERGY. <span>YAARLINK</span></div>
          </div>
        </section>

        <section className={styles.finalCta} id="get-started">
          <div className={styles.glass + " " + styles.ctaPanel}><div className={styles.ctaDecor} aria-hidden="true">✳</div><span className={styles.eyebrow}>YOUR NEXT CONNECTION STARTS HERE</span><h2>Big things begin<br />with a <em>good yaar.</em></h2><p>Bring your idea, your business or your creativity. Let’s find the right people to grow with.</p><div className={styles.heroActions}><a href="/" className={styles.primaryButton}>Back to YaarLink <Arrow /></a><a href="#top" className={styles.textButton}>Back to top ↑</a></div><span className={styles.ctaFoot}>A PLATFORM FOR BRANDS, CREATORS & COMMUNITIES.</span></div>
        </section>
      </main>

      <footer className={styles.footer}><a className={styles.wordmark} href="#top"><BrandMark /><span>yaar<span>link</span></span></a><span>Real people. Meaningful partnerships.</span><span>DESIGN CONCEPT PREVIEW · NOT A LIVE PRODUCT UPDATE</span></footer>
    </div>
  );
}
