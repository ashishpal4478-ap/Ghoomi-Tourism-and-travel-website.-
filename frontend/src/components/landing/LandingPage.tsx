'use client'
import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { authApi } from '../../services/auth-api'
import { categories, destinations, styles } from './content'
import s from './landing.module.css'
import {
  MapPin,
  LocateFixed,
  CalendarDays,
  BriefcaseBusiness,
  Users,
  Search,
  Compass, Trees, Umbrella, MountainSnow, Landmark, Building2,
  Plane, TrainFront, BusFront, CarTaxiFront, CarFront,
  Hotel, Palmtree, BedDouble, Star, House, Utensils, CookingPot,
  Mountain, Wallet, Ticket, Camera, Map, ClipboardList, Route, Sparkles,
  type LucideIcon
} from 'lucide-react'
function Section({ id, title, subtitle, children, alternate = false }: { id?: string; title: string; subtitle?: string; children: React.ReactNode; alternate?: boolean }) {
  return <section id={id} className={alternate ? s.alternate : s.section}><div className={s.container}><h2>{title}</h2>{subtitle && <p className={s.subtitle}>{subtitle}</p>}{children}</div></section>
}
const featureIcons: Record<string, LucideIcon> = {
  Adventure: Compass,
  Nature: Trees,
  Beach: Umbrella,
  Mountains: MountainSnow,
  'Cultural Experiences': Landmark,
  'City Breaks': Building2,
  Flights: Plane,
  Trains: TrainFront,
  Buses: BusFront,
  Cabs: CarTaxiFront,
  'Rental Vehicles': CarFront,
  Hotels: Hotel,
  Resorts: Palmtree,
  'Budget Stays': BedDouble,
  'Luxury Stays': Star,
  Homestays: House,
  Restaurants: Utensils,
  'Local Food': CookingPot,
  Attractions: Landmark,
  'Adventure Activities': Mountain,
  Transportation: CarFront,
  Accommodation: BedDouble,
  Food: Utensils,
  Activities: Compass,
  'Other Expenses': Wallet,
  '1. Discover': Search,
  '2. Plan': CalendarDays,
  '3. Book': Ticket,
  '4. Enjoy': Camera,
  'Destination Discovery': MapPin,
  'Trip Planning': Map,
  'Budget Organization': Wallet,
  'Trip Management': ClipboardList,
}

function ServiceCards({ items }: { items: string[] }) {
  return (
    <div className={s.serviceGrid}>
      {items.map(item => {
        const Icon = featureIcons[item] || Compass
        return (
          <article key={item} className={s.serviceCard}>
            <span className={s.smallMark} aria-hidden="true">
              <Icon size={25} strokeWidth={1.8} />
            </span>
            <h3>{item}</h3>
          </article>
        )
      })}
    </div>
  )
}

export default function LandingPage() {
  const [account, setAccount] = useState<'checking' | 'guest' | 'user' | 'other' | 'unavailable'>('checking')
  const [menu, setMenu] = useState(false)
  const [category, setCategory] = useState('All Destinations')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [notice, setNotice] = useState('')
  const [today, setToday] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    let active = true
    const now = new Date(); setToday(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`)
    authApi.me().then(({user}) => { if (active) setAccount(user.role === 'USER' ? 'user' : 'other') }).catch((err: {status?: number}) => { if (active) setAccount(err.status === 401 || err.status === 403 ? 'guest' : 'unavailable') })
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      if (motion.matches) {
        video.current?.pause()
      } else {
        void video.current?.play().catch(() => {})
      }
    }
    apply(); motion.addEventListener('change', apply)
    return () => { active = false; motion.removeEventListener('change', apply) }
  }, [])
  // /profile is the existing post-login destination. Switch to /dashboard only when that protected route is ready.
  const memberHref = account === 'user' || account === 'other' ? '/profile' : '/login'
  function selectCategory(value: string) { setCategory(value); setFilter(''); setQuery(''); document.getElementById('destinations')?.scrollIntoView({behavior:'auto'}) }
  function search(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setCategory('All Destinations'); setFilter(query.trim()); setNotice('Showing matches from the destination guide only. Live stays, prices and availability are not connected.'); document.getElementById('destinations')?.scrollIntoView({behavior:'auto'}) }
  const matches = destinations.filter(d => (category === 'All Destinations' || category === 'Popular Destinations' || d.styles.includes(category)) && `${d.name} ${d.region}`.toLowerCase().includes(filter.toLowerCase()))
  return <div className={s.root}>
    <nav className={s.categories} aria-label="Destination categories">{categories.map(c => <button key={c} type="button" onClick={() => selectCategory(c)}>{c}</button>)}</nav>
    <main>
      <section id="hero" className={s.hero}>
        <video
  ref={video}
  className={s.video}
  autoPlay
  muted
  loop
  playsInline
  preload="metadata"
  poster="/landing/poster.jpg"
  aria-hidden="true"
>
  <source src="/landing/hero.mp4" type="video/mp4" />
</video>
        <div className={s.shade} />
        <header className={s.navbar}>
          <Link href="/" className={s.logo}><img src="/landing/logo.webp" alt="Ghoomi" width={100} height={36} /></Link>
          <button className={s.mobileToggle} aria-expanded={menu} aria-controls="landing-nav" onClick={() => setMenu(!menu)} type="button">Menu</button>
          <nav id="landing-nav" className={`${s.navLinks} ${menu ? s.open : ''}`} aria-label="Main navigation"><a href="#hero" onClick={() => setMenu(false)}>Home</a><a href="#destinations" onClick={() => setMenu(false)}>Explore Destinations</a><Link href={memberHref}>Plan a Trip</Link><a href="#why-ghoomi" onClick={() => setMenu(false)}>About</a></nav>
          <div className={s.auth}>{account === 'user' || account === 'other' ? <Link className={s.primary} href="/profile">My Account</Link> : <><Link className={s.outline} href="/login">Login</Link><Link className={s.primary} href="/signup">Sign Up</Link></>}</div>
        </header>
        <div className={s.heroContent}><h1>Your Journey, <span>Your Way.</span></h1><p>Discover destinations, plan smarter and create unforgettable travel experiences with Ghoomi.</p>
          <form className={s.search} onSubmit={search}>
            <label className={`${s.destinationField} ${s.iconField}`}>
              <MapPin className={s.fieldIcon} size={22} aria-hidden="true" />
              <span className={s.fieldContent}>
                <span>Destination</span>
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Where do you want to go?" />
              </span>
            </label>
            <button className={s.nearby} type="button" onClick={() => setNotice('Nearby discovery is not connected. Enter a destination to browse the guide.')}>
              <LocateFixed size={18} aria-hidden="true" /> Nearby
            </button>
            <label className={s.iconField}>
              <CalendarDays className={s.fieldIcon} size={21} aria-hidden="true" />
              <span className={s.fieldContent}>
                <span>Start Date</span>
                <input aria-label="Start Date" type="date" min={today || undefined} value={checkIn} onChange={e => { setCheckIn(e.target.value); if (checkOut <= e.target.value) setCheckOut('') }} />
              </span>
            </label>
            <label className={s.iconField}>
              <CalendarDays className={s.fieldIcon} size={21} aria-hidden="true" />
              <span className={s.fieldContent}>
                <span>End Date</span>
                <input aria-label="End Date" type="date" min={checkIn ? (() => {const d=new Date(checkIn+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)})() : today || undefined} value={checkOut} onChange={e => setCheckOut(e.target.value)} />
              </span>
            </label>
            <label className={`${s.travelType} ${s.iconField}`}>
              <BriefcaseBusiness className={s.fieldIcon} size={22} aria-hidden="true" />
              <span className={s.fieldContent}>
                <span>Travel Type</span>
                <select defaultValue="" aria-label="Travel Type">
                  <option value="" disabled>Select type</option>
                  <option value="solo">Solo Trip</option>
                  <option value="couple">Couple Trip</option>
                  <option value="family">Family Trip</option>
                  <option value="friends">Friends Trip</option>
                  <option value="group">Group Trip</option>
                </select>
              </span>
            </label>
            <label className={`${s.travellers} ${s.iconField}`}>
              <Users className={s.fieldIcon} size={22} aria-hidden="true" />
              <span className={s.fieldContent}>
                <span>Travellers</span>
                <select defaultValue="1" aria-label="Number of travellers">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </span>
            </label>
            <button className={s.primary} type="submit"><Search size={20} aria-hidden="true" /> Search</button>
          </form>{notice && <p role="status" className={s.notice}>{notice}</p>}
        </div>
      
      </section>
      <div className={s.strip}><a href="#destinations">✈ Destination Discovery</a><a href="#ai-planner">✧ Trip Planning</a><a href="#accommodation">▤ Stays &amp; Experiences</a><a href="#budget">♡ Travel Budgeting</a></div>
      <Section id="offers" title="Exclusive Travel Offers" subtitle="Offers will appear when verified travel deals are connected."><div className={s.empty}>Live offers are not available here yet.</div></Section>
      <Section id="destinations" title="Explore Destinations" subtitle="Discover places for your next journey." alternate>
        <p className={s.subtitle}>Destination guide only — travel dates, travel type and traveller count are not used for live availability searches.</p><div className={s.filters}><span>{filter ? `Search: ${filter}` : category}</span><button type="button" onClick={() => {setCategory('All Destinations');setFilter('');setQuery('')}}>Show all</button></div>
        <div className={s.destinationGrid}>{matches.map(d => <article key={d.name} className={s.destinationCard}><div className={s.destinationArt} aria-hidden="true"><span>⌖</span></div><div className={s.cardBody}><small>{d.region}</small><h3>{d.name}</h3><button type="button" className={s.secondary} onClick={() => {setQuery(d.name);document.getElementById('hero')?.scrollIntoView({behavior:'auto'})}}>Select destination</button></div></article>)}</div>{!matches.length && <p className={s.empty}>No matching destinations in this guide. Try another place.</p>}
      </Section>
      <Section title="Browse by Travel Style">
        <div className={s.serviceGrid}>
          {styles.map(style => {
            const Icon = featureIcons[style] || Compass
            return (
              <button type="button" key={style} className={s.serviceCard} onClick={() => selectCategory(style)}>
                <span className={s.smallMark} aria-hidden="true">
                  <Icon size={25} strokeWidth={1.8} />
                </span>
                <span>{style}</span>
              </button>
            )
          })}
        </div>
      </Section>
      <Section id="ai-planner" title="Plan Your Perfect Trip with AI" subtitle="AI itinerary generation is not connected yet." alternate><div className={s.planner}><div className={s.panel}><h3 className={s.panelTitle}><Sparkles size={24} strokeWidth={1.8} aria-hidden="true" /> Trip preferences</h3><p>Starting location · Destination · Travel dates · Travellers · Budget · Interests</p><Link className={s.primary} href={memberHref}>Go to your account</Link></div><div className={s.panel}><h3 className={s.panelTitle}><Route size={24} strokeWidth={1.8} aria-hidden="true" /> Day-wise itinerary</h3><p>Your itinerary will appear when the planning service is available.</p></div></div></Section>
      <Section id="transportation" title="Seamless Transportation" subtitle="Travel categories — live transport search is not connected."><ServiceCards items={['Flights','Trains','Buses','Cabs','Rental Vehicles']} /></Section>
      <Section id="accommodation" title="Stays for Every Budget" subtitle="Accommodation categories — live availability is not connected." alternate><ServiceCards items={['Hotels','Resorts','Budget Stays','Luxury Stays','Homestays']} /></Section>
      <Section id="food-activities" title="Food & Local Experiences" subtitle="Explore travel experience categories."><ServiceCards items={['Restaurants','Local Food','Attractions','Adventure Activities']} /></Section>
      <Section id="budget" title="Smart Budget Planner" subtitle="Expense estimates are not connected yet." alternate>
        <div className={s.panel}>
          <div className={s.budgetHeader}>
            <h3 className={s.budgetTitle}><Wallet size={23} strokeWidth={1.8} aria-hidden="true" /> Expense categories</h3>
            <span>Not calculated</span>
          </div>
          {['Transportation','Accommodation','Food','Activities','Other Expenses'].map(item => {
            const Icon = featureIcons[item] || Wallet
            return (
              <div className={s.budgetRow} key={item}>
                <div className={s.budgetItem}>
                  <Icon size={21} strokeWidth={1.8} aria-hidden="true" />
                  <span>{item}</span>
                </div>
                <span>—</span>
              </div>
            )
          })}
        </div>
      </Section>
      <Section id="why-ghoomi" title="How Ghoomi Works" subtitle="Our intended travel journey; planning and booking services are being developed."><ServiceCards items={['1. Discover','2. Plan','3. Book','4. Enjoy']} /><h2 className={s.subheading}>Why Choose Ghoomi</h2><ServiceCards items={['Destination Discovery','Trip Planning','Budget Organization','Trip Management']} /></Section>
      <Section title="Traveller Reviews" alternate><div className={s.empty}>Verified traveller reviews are not connected to this page yet.</div></Section>
      <section className={s.cta}><h2>Your Next Adventure Is Waiting.</h2><p>Find inspiration for your next journey.</p><div><Link href={memberHref} className={s.whiteButton}>{account === 'user' || account === 'other' ? 'My Account' : 'Login'}</Link><a href="#destinations" className={s.outline}>Explore Destinations</a></div></section>
    </main>
    <footer className={s.footer}><div className={s.container}><div className={s.footerGrid}><div><Link href="/"><img src="/landing/logo.webp" width={120} height={44} alt="Ghoomi" /></Link><p>Your Journey, Your Way.</p></div><div><h3>Explore</h3><a href="#destinations">Destinations</a><a href="#transportation">Travel categories</a><a href="#why-ghoomi">About</a><Link href="/contact">Contact</Link></div><div><h3>Account</h3><Link href="/login">Login</Link><Link href="/signup">Sign Up</Link><Link href="/forgot-password">Forgot Password</Link></div></div><div className={s.copyright}>© Ghoomi Travel Platform</div></div></footer>
  </div>
}
