import { createApp } from 'vue'
import '@lichess-org/chessground/assets/chessground.base.css'
import './style.css'
import App from './App.vue'
import { installMode } from './services/mode'
import { installOffline } from './services/update'

installMode()
createApp(App).mount('#app')
installOffline()
