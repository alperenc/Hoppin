import { Image } from 'react-native';
import { BrandWordmark } from '@/src/components/BrandWordmark';
import { useRouter } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { CSSProperties, MouseEvent } from 'react';
import { Book, Map, Compass, User } from 'lucide-react-native';
import { addActionIcons } from '@/src/components/addActionIcons';
import { useHoppinTheme } from '@/src/components/hoppinTheme';
import { getWebCreationAction, getWebDestination, type WebDestination } from '@/src/lib/webNavigation';

const icons = { home: Book, passport: Map, discover: Compass, profile: User };
function isPlainLinkClick(e: MouseEvent<HTMLAnchorElement>) {
  return !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}
export function WebNavigation({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const router = useRouter();
  const theme = useHoppinTheme();
  const creation = getWebCreationAction(state.routes[state.index]?.name);
  const variables = {
    '--nav-bg': theme.background, '--nav-border': theme.border, '--nav-text': theme.text,
    '--nav-muted': theme.secondaryText, '--nav-primary':theme.primary,
    '--nav-on-primary':theme.onPrimary, '--nav-focus':theme.link,
  } as CSSProperties;
  const go = (route: typeof state.routes[number], index: number, event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainLinkClick(event)) return;
    event.preventDefault();
    const result = emitter.emit({type:'tabPress',target:route.key,canPreventDefault:true});
    if (state.index !== index && !result.defaultPrevented) navigateToTab(route.key);
  };
  return <header className="hoppin-web-header" style={variables}>
    <style>{css}</style>
    <div className="hoppin-web-header-inner">
      <a className="hoppin-web-brand" href="/home" aria-label="Hoppin home" onClick={e=>{const i=state.routes.findIndex(r=>r.name==='home');if(i>=0)go(state.routes[i],i,e);}}>
        <BrandWordmark width={138} decorative />
      </a>
      <nav className="hoppin-web-nav" aria-label="Primary navigation">
        {(['discover','home','passport','profile'] as WebDestination[]).map(name=>{
          const index=state.routes.findIndex(route=>route.name===name);
          const route=state.routes[index]; const destination=getWebDestination(name);
          if(!route||!destination)return null;
          const Icon=icons[name];
          return <a key={route.key} href={destination.href} aria-current={state.index===index?'page':undefined} className="hoppin-web-nav-link" onClick={event=>go(route,index,event)}>
            <Icon size={17} color="currentColor" aria-hidden={true}/><span>{destination.label}</span>
          </a>;
        })}
      </nav>
      <div className="hoppin-web-create-slot">{creation?<a className="hoppin-web-create" aria-label={creation.accessibilityLabel} href={creation.href} onClick={event=>{
        if(isPlainLinkClick(event)){event.preventDefault();router.push(creation.href);}
      }}><Image source={addActionIcons[creation.kind]} accessibilityElementsHidden style={{width:19,height:19,tintColor:theme.onPrimary}}/><span>{creation.label}</span></a>:null}</div>
    </div>
  </header>;
}
const css = `
.hoppin-web-header{flex:none;width:100%;background:var(--nav-bg);color:var(--nav-text);border-bottom:1px solid var(--nav-border);font-family:system-ui,sans-serif;z-index:5}
.hoppin-web-header-inner{height:74px;max-width:1296px;margin:auto;padding:0 34px;display:flex;align-items:center;justify-content:space-between;gap:26px;box-sizing:border-box}
.hoppin-web-brand{display:flex;align-items:center;gap:10px;width:180px;color:var(--nav-text);text-decoration:none;font-weight:800;font-size:28px;letter-spacing:-1.4px}
.hoppin-web-nav{display:flex;align-items:center;gap:26px;height:100%;white-space:nowrap}
.hoppin-web-nav-link{display:flex;align-items:center;gap:7px;height:100%;box-sizing:border-box;border-bottom:2px solid transparent;color:var(--nav-muted);font-size:14px;font-weight:550;text-decoration:none}
.hoppin-web-nav-link[aria-current=page]{border-bottom-color:var(--nav-primary);color:var(--nav-text);font-weight:700}
.hoppin-web-nav-link:hover{color:var(--nav-primary)}
.hoppin-web-create-slot{width:180px;display:flex;justify-content:flex-end}
.hoppin-web-create{display:flex;align-items:center;gap:8px;border-radius:999px;padding:12px 18px;white-space:nowrap;background:var(--nav-primary);color:var(--nav-on-primary);font-size:14px;font-weight:650;text-decoration:none}
.hoppin-web-create:hover{filter:brightness(.94)}
.hoppin-web-header a:focus-visible{outline:2px solid var(--nav-focus);outline-offset:4px}
@media(max-width:1100px){.hoppin-web-nav{gap:17px}.hoppin-web-header-inner{padding:0 24px;gap:16px}.hoppin-web-brand,.hoppin-web-create-slot{width:155px}}
`;
