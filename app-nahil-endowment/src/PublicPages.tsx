import { Link } from 'react-router-dom'
import { useEffect } from 'react'
import content from './publicContent.json'
import './PublicPages.css'
const name = 'The Eng. Nahil Wijesuriya Endowment Fund'
const links = [['/','Home'],['/about','About the Fund'],['/what-we-support','What We Support'],['/how-to-apply','How to Apply'],['/founder','About the Founder'],['/contact','Contact'],['/privacy','Privacy Notice']]
const email = import.meta.env.VITE_FUND_CONTACT_EMAIL || ''
const published = import.meta.env.VITE_PRIVACY_PUBLICATION_DATE || '[date of publication]'
export function SiteHeader(){return <header className="nwef-header"><Link className="brand" to="/"><span className="brand-mark">NW</span><span>NWEF</span></Link><nav aria-label="Main navigation">{links.slice(0,6).map(([url,label])=><Link key={url} to={url}>{label}</Link>)}</nav><Link className="nwef-button" to="/apply">Apply Now</Link></header>}
export function SiteFooter(){return <footer className="nwef-footer"><strong>{name}</strong><nav aria-label="Footer navigation">{links.map(([url,label])=><Link key={url} to={url}>{label}</Link>)}<Link to="/apply">Apply Now</Link></nav></footer>}
function Paragraphs({items}:{items:string[]}){return <>{items.map((p,i)=><p key={i}>{p}</p>)}</>}
function CTA(){return <Link className="nwef-button" to="/apply">Apply Now</Link>}
function Criteria({text}:{text:string[]}){return <ul>{text.join('\n').split('\n').filter(x=>x.startsWith('- ')).map(x=><li key={x}>{x.slice(2)}</li>)}</ul>}
const titles:Record<string,string>={home:name,about:'About the Fund',support:'What We Support',how:'How to Apply',founder:'About the Founder',apply:'Apply Now',contact:'Contact',privacy:'Privacy Notice'}
export function PublicPage({page}:{page:string}){
useEffect(()=>{document.title=`${titles[page]} | NWEF`},[page])
return <main className={'nwef-public nwef-'+page}><p className="eyebrow">NWEF</p><h1>{titles[page]}</h1>
{page==='home'&&<><h2>A lasting gift to the Trinity family, for the next generation.</h2><p>{content.intro}</p><CTA/><p><Link to="/about">Discover the Fund</Link></p></>}
{page==='about'&&<><Paragraphs items={content.about}/><h2>How the Fund is governed</h2><div className="nwef-grid">{content.governance.filter((_,i)=>i%2===0).map((heading,i)=><section key={heading}><h3>{heading}</h3><p>{content.governance[i*2+1]}</p></section>)}</div></>}
{page==='support'&&<><h2>Fee Assistance for the Children of Old Trinitians</h2><Paragraphs items={content.fee}/><CTA/><h2>Sports Scholarships</h2><Paragraphs items={content.sports}/><CTA/></>}
{page==='how'&&<><div className="nwef-steps">{content.steps.join('\n').split('\n').filter(Boolean).map(step=><section key={step}>{step}</section>)}</div><p>{content.eligibility}</p><CTA/></>}
{page==='founder'&&<><img className="nwef-portrait" src="https://www.eastwest.lk/images/nahil-wijesuriya.jpg" alt="Eng. Nahil Wijesuriya"/><Paragraphs items={content.founder}/><blockquote>{content.quote}</blockquote></>}
{page==='apply'&&<><div className="nwef-grid">{[['A','Fee Assistance for Children of Old Trinitians',content.feeCriteria,'Apply for Fee Assistance'],['B','Sports Scholarships',content.sportsCriteria,'Apply for a Sports Scholarship']].map(([stream,title,criteria,button])=><section key={String(stream)}><h2>{title}</h2><Criteria text={criteria as string[]}/><Link className="nwef-button" to={'/apply/new?stream='+stream}>{button}</Link></section>)}</div><p>Applicants will be invited for an interview if required.</p><Link to="/apply/sign-in">Returning applicants: sign in</Link></>}
{page==='contact'&&<><p>{name}</p>{email?<a href={'mailto:'+email}>{email}</a>:<p>Official contact email pending confirmation.</p>}</>}
{page==='privacy'&&<><p>Last updated: {published}</p><p>Draft notice version: NWEF-privacy-v1. Publication subject to legal approval.</p>{content.privacy.replaceAll('[email address]',email||'[email address]').split('\n\n').map((p,i)=>p.startsWith('## ')?<h2 key={i}>{p.slice(3)}</h2>:p.startsWith('- ')?<Criteria key={i} text={[p]}/>:<p key={i}>{p}</p>)}</>}
</main>}
