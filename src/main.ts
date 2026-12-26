import { createApp } from 'vue'
import '@lichess-org/chessground/assets/chessground.base.css'
import './style.css'
import App from './App.vue'
import { installPieces } from './components/pieces'

installPieces()
createApp(App).mount('#app')
