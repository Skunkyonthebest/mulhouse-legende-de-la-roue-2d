// Bandeau « FLASH INFO » désactivé pour maximiser l'espace de jeu (API conservée pour compatibilité)

export class FlashInfoTicker {
  constructor() {
    this.enabled = false;
    this.text = '';
    this.urgentText = '';
    this.alertTimer = 0;
    this.offset = 0;
  }

  setUrgentMessage(msg) {
    this.urgentText = msg || '';
    this.alertTimer = 0;
    this.text = this.urgentText;
    this.offset = 0;
  }

  update(_dt) {
    // Bandeau masqué : aucune animation de texte nécessaire
  }

  render(_ctx, _viewW, _viewH, _isMobile) {
    // Bandeau volontairement supprimé pour offrir un plus grand espace de jeu
  }
}

