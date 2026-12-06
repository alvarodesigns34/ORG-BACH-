import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { hrefFor, type RouteId } from '@/router'
import { scrollBehavior, useMediaQuery } from '@/ui/motion'
import { cx } from '@/ui/primitives'
import { Modal } from '@/ui/Modal'
import { createLiquidGlassNav } from '@/ui/liquidGlassNav'
import { MOBILE_PRIMARY, NAV_ITEMS, NAV_TINTS, tintFill } from './navigation'

interface MobileNavProps {
  current: RouteId
  badges: Partial<Record<RouteId, number>>
}
const MORE_ITEMS = NAV_ITEMS.filter(i => !MOBILE_PRIMARY.includes(i.id) && i.id !== 'ajustes')
const ALL_ITEMS = NAV_ITEMS.filter(i => i.id !== 'ajustes')

/** The optical surface is decorative; real links retain routing and accessibility. */
export function MobileNav({ current, badges }: MobileNavProps) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const wide = useMediaQuery('(min-width: 700px)')
  const tabs = useMemo(() => wide
    ? ALL_ITEMS.map(item => ({id:item.id as RouteId | 'mas',label:item.label}))
    : [...MOBILE_PRIMARY.map(id => ({id:id as RouteId | 'mas',label:id === 'calendario' ? 'Agenda' : NAV_ITEMS.find(i=>i.id===id)!.label})),{id:'mas' as const,label:'Más'}], [wide])
  const ownIndex = tabs.findIndex(t=>t.id===current)
  const restIndex = ownIndex >= 0 ? ownIndex : current === 'ajustes' || wide ? -1 : tabs.length-1
  const stage = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const nav = useRef<HTMLElement>(null)
  const controller = useRef<ReturnType<typeof createLiquidGlassNav> | null>(null)
  const latest = useRef({current,restIndex})
  latest.current = {current,restIndex}
  const badgeKey = tabs.map(t=>t.id==='mas'?0:badges[t.id]??0).join(',')

  useEffect(() => {
    if(!stage.current || !surface.current || !nav.current)return
    const host=surface.current
    const canvas=document.createElement('canvas')
    canvas.setAttribute('aria-hidden','true');host.append(canvas)
    const renderer=createLiquidGlassNav(stage.current,canvas,nav.current,{
      labels:tabs.map(t=>t.label), selected:latest.current.restIndex,
      badges:badgeKey.split(',').map(Number),
      onSelect(index){
        const tab=tabs[index]
        if(tab.id==='mas') {
          setSheetOpen(true)
          controller.current?.setSelected(latest.current.restIndex)
        } else if(tab.id===latest.current.current) window.scrollTo({top:0,behavior:scrollBehavior()})
        else window.location.hash=hrefFor(tab.id).slice(1)
      },
    })
    controller.current=renderer
    return ()=>{renderer.destroy();host.replaceChildren();controller.current=null}
  },[tabs,badgeKey])

  useEffect(()=>controller.current?.setSelected(restIndex),[restIndex])
  return <>
    <div aria-hidden className="edge-bottom lg:hidden" />
    <div className="app-tabbar orbita-liquid-wrap lg:hidden">
      <div className="orbita-liquid-stage" ref={stage}>
        <div className="orbita-liquid-surface" ref={surface} aria-hidden />
        <nav ref={nav} className="orbita-liquid-tabs" aria-label="Secciones">
          {tabs.map((tab,index)=>tab.id==='mas'
            ? <button key={tab.id} data-tab="" type="button" aria-haspopup="dialog" aria-expanded={sheetOpen}
                className="orbita-liquid-tab" onClick={e=>{if(e.detail===0)setSheetOpen(true)}}>Más</button>
            : <a key={tab.id} data-tab="" href={hrefFor(tab.id)} draggable={false}
                aria-current={index===restIndex?'page':undefined} className="orbita-liquid-tab">
                {tab.label}{!!badges[tab.id] && <span className="sr-only">, {badges[tab.id]} pendientes</span>}
              </a>)}
        </nav>
      </div>
    </div>
    <MoreSheet open={sheetOpen} onClose={()=>setSheetOpen(false)} current={current} />
  </>
}

/** Hoja «Más»: el resto de secciones, como una lista agrupada de iOS. */
function MoreSheet({
  open,
  onClose,
  current,
}: {
  open: boolean
  onClose: () => void
  current: RouteId
}) {
  return (
    <Modal open={open} onClose={onClose} title="Más">
      <ul className="rounded-[18px] bg-canvas dark:bg-raised/60 overflow-hidden">
        {MORE_ITEMS.map((item, index) => {
          const active = item.id === current
          return (
            <li key={item.id}>
              <a
                href={hrefFor(item.id)}
                onClick={onClose}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex items-center gap-3.5 pl-3.5 pr-3 h-[3.25rem] transition-colors duration-150',
                  'active:bg-fill',
                )}
              >
                <span
                  className="tile grid place-items-center size-[30px] rounded-[8px] text-white shrink-0"
                  style={{ background: tintFill(NAV_TINTS[item.id]) }}
                >
                  <item.icon className="size-[18px]" strokeWidth={2.2} />
                </span>
                <span
                  className={cx(
                    'flex-1 min-w-0 h-full flex items-center gap-3 text-[1.0625rem]',
                    index > 0 && 'border-t border-hairline',
                    active ? 'font-semibold text-accent' : 'text-ink',
                  )}
                >
                  <span className="flex-1 truncate">{item.label}</span>
                  <ChevronRight className="size-4 text-ink-3 shrink-0" strokeWidth={2.4} />
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}

