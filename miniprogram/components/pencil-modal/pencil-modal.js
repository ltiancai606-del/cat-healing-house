Component({
  properties: {
    visible: { type: Boolean, value: false },
    title: { type: String, value: '' },
    confirmText: { type: String, value: '我已知晓' },
    cancelText: { type: String, value: '' },
    showClose: { type: Boolean, value: true },
    closeOnMask: { type: Boolean, value: true }
  },
  methods: {
    noop() {},
    onMaskTap() {
      if (this.data.closeOnMask) this.triggerEvent('close');
    },
    onClose() {
      this.triggerEvent('close');
    },
    onCancel() {
      this.triggerEvent('cancel');
      this.triggerEvent('close');
    },
    onConfirm() {
      this.triggerEvent('confirm');
    }
  }
});
