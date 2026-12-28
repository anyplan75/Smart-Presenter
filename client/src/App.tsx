import OperatorApp from './operator/OperatorApp';
import BroadcastOut from './out/BroadcastOut';
import MainOut from './out/MainOut';
import PrompterOut from './out/PrompterOut';

export default function App() {
  const path = window.location.pathname;
  if (path.startsWith('/out/main')) return <MainOut />;
  if (path.startsWith('/out/broadcast')) return <BroadcastOut />;
  if (path.startsWith('/out/prompter')) return <PrompterOut />;
  return <OperatorApp />;
}
