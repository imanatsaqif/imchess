import { createApp } from 'vue'
import '@lichess-org/chessground/assets/chessground.base.css'
import './style.css'
import App from './App.vue'
import { installPieces } from './components/pieces'
import { installOffline } from './services/update'

installPieces()
createApp(App).mount('#app')
installOffline()
