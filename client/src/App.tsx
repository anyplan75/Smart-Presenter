import ControlApp from './control/ControlApp';
import OperatorApp from './operator/OperatorApp';
import BroadcastOut from './out/BroadcastOut';
import MainOut from './out/MainOut';
import PrompterOut from './out/PrompterOut';

function isNativeControl(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export default function App() {
  const path = window.location.pathname;
  // 아이폰·아이패드 앱은 출력 화면을 열지 않고 조종만 합니다.
  if (isNativeControl() || path.startsWith('/control')) return <ControlApp />;
  if (path.startsWith('/out/main')) return <MainOut />;
  if (path.startsWith('/out/broadcast')) return <BroadcastOut />;
  if (path.startsWith('/out/prompter')) return <PrompterOut />;
  return <OperatorApp />;
}
