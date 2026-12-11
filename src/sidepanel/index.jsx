import { render } from 'preact';
import { SidepanelApp } from './SidepanelApp.jsx';

const container = document.getElementById('root');
if (container) {
  render(<SidepanelApp />, container);
}
