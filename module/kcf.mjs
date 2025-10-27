const CONSTANTS = {
  MODULE_ID: "keep-chatform",
  PLACEHOLDER_CLASS: "kcf-placeholder",
};

/**
 * Keep ChatForm class
 */
class KeepChatForm {
  // Property
  static isFeatureActive = false;
  static isChatInputFocused = false;
  static sidebarChatForm = null;
  static popoutChatForm = null;
  static realControls = null;
  static realMessage = null;
  static placeholderControls = null;
  static placeholderMessage = null;
  static anchorControlsPrev = null;
  static anchorControlsNext = null;
  static anchorMessagePrev = null;
  static anchorMessageNext = null;
  static chatDrafts = {
    sidebar: { text: "", rollMode: "publicroll" },
    popout: { text: "", rollMode: "publicroll" },
  };
  static boundListeners = {};

  /**
   * Callback init hook
   */
  static init() {
    Hooks.once("ready", this._onReady.bind(this));
    Hooks.on("renderChatInput", this.onRenderChatInput.bind(this));
    Hooks.on("closeApplicationV2", this.onCloseChatPopout.bind(this));
  }

  /**
   * Callback ready hook
   */
  static _onReady() {
    // Pre-activated
    setTimeout(async () => {
      const sidebarContent = document.getElementById("sidebar-content");
      const sidebar = document.getElementById("sidebar");
      if (!sidebarContent || !sidebar) return;

      const wasExpanded = sidebarContent.classList.contains("expanded");
      const originalTab = ui.sidebar.tabGroups.primary;

      if (wasExpanded && originalTab === "chat") return;

      sidebar.style.opacity = "0";
      sidebar.style.pointerEvents = "none";

      if (!wasExpanded) await ui.sidebar.expand();

      await ui.sidebar.changeTab("chat", "primary");
      await ui.sidebar.changeTab(originalTab, "primary");

      if (!wasExpanded) await ui.sidebar.collapse();
      sidebar.style.opacity = "1";
      sidebar.style.pointerEvents = "auto";
    }, 0);
  }

  /**
   * Callback renderChatInput hook
   */
  static onRenderChatInput(app, html, data) {
    if (ui.chat.popout?.element && !this.isFeatureActive) {
      setTimeout(() => this._initializeFeature(), 0);
    }
  }

  /**
   * Callback closeApplicationV2 hook
   */
  static onCloseChatPopout(app, html) {
    if (app.id === "chat-popout" && this.isFeatureActive) {
      this._cleanup();
    }
  }

  /**
   * Initialize
   */
  static _initializeFeature() {
    if (this.isFeatureActive) return;

    this.sidebarChatForm = document.querySelector("#chat > .chat-form");
    this.popoutChatForm = ui.chat.popout.element.querySelector(".chat-form");
    if (!this.sidebarChatForm || !this.popoutChatForm) return;

    this.realControls = this.popoutChatForm.querySelector("#chat-controls");
    this.realMessage = this.popoutChatForm.querySelector("#chat-message");
    if (!this.realControls || !this.realMessage) return;

    // Save anchor
    this.anchorControlsPrev = this.realControls.previousElementSibling;
    this.anchorControlsNext = this.realControls.nextElementSibling;
    this.anchorMessagePrev = this.realMessage.previousElementSibling;
    this.anchorMessageNext = this.realMessage.nextElementSibling;

    this.placeholderControls = this.realControls.cloneNode(true);
    this.placeholderMessage = this.realMessage.cloneNode(true);
    this.placeholderControls.classList.add(CONSTANTS.PLACEHOLDER_CLASS);
    this.placeholderMessage.classList.add(CONSTANTS.PLACEHOLDER_CLASS);

    this.realControls.remove();
    this.realMessage.remove();

    this._placeComponents(this.popoutChatForm, {
      controls: this.realControls,
      message: this.realMessage,
    });
    this._placeComponents(this.sidebarChatForm, {
      controls: this.placeholderControls,
      message: this.placeholderMessage,
    });

    this._updatePlaceholderState("sidebar");
    this._addEventListeners();

    this.isFeatureActive = true;
  }

  /**
   * Place component
   */
  static _placeComponents(targetForm, components) {
    const { controls, message } = components;

    const isAnchorValid = (anchor) =>
      anchor === null || targetForm.contains(anchor);

    // Placement Message
    let messagePlaced = false;

    if (
      isAnchorValid(this.anchorMessagePrev) &&
      isAnchorValid(this.anchorMessageNext)
    ) {
      targetForm.insertBefore(message, this.anchorMessageNext);
      messagePlaced = true;
    }
    if (!messagePlaced && isAnchorValid(this.anchorMessageNext)) {
      targetForm.insertBefore(message, this.anchorMessageNext);
      messagePlaced = true;
    }
    if (!messagePlaced && isAnchorValid(this.anchorMessagePrev)) {
      this.anchorMessagePrev.after(message);
      messagePlaced = true;
    }
    if (!messagePlaced) {
      targetForm.appendChild(message);
    }

    // Placement Controls
    let controlsPlaced = false;
    let refNodeNext = this.anchorControlsNext;
    if (refNodeNext === this.realMessage) {
      refNodeNext = message;
    }

    if (isAnchorValid(this.anchorControlsPrev) && isAnchorValid(refNodeNext)) {
      targetForm.insertBefore(controls, refNodeNext);
      controlsPlaced = true;
    }
    if (!controlsPlaced && isAnchorValid(refNodeNext)) {
      targetForm.insertBefore(controls, refNodeNext);
      controlsPlaced = true;
    }
    if (!controlsPlaced && isAnchorValid(this.anchorControlsPrev)) {
      this.anchorControlsPrev.after(controls);
      controlsPlaced = true;
    }
    if (!controlsPlaced) {
      targetForm.prepend(controls);
    }
  }

  /**
   * Keep placeholder state
   */
  static _updatePlaceholderState(location) {
    const draft = this.chatDrafts[location];
    this.placeholderMessage.value = draft.text;
    const buttons = this.placeholderControls.querySelectorAll(
      "[data-action='rollMode']"
    );
    buttons.forEach((btn) => {
      const isPressed = btn.dataset.rollMode === draft.rollMode;
      btn.setAttribute("aria-pressed", isPressed);
    });
  }

  /**
   * Forcus method
   */
  static _swapChatForms(event) {
    if (this.isChatInputFocused) return;
    const destinationForm = event.currentTarget;
    if (this.realControls.parentElement === destinationForm) return;

    let focusSelector = null;
    if (event.type === "focusin" && event.target) {
      const target = event.target;
      if (target.id) focusSelector = `#${target.id}`;
      else if (target.dataset.action) {
        focusSelector = `[data-action="${target.dataset.action}"]`;
        if (target.dataset.rollMode) {
          focusSelector += `[data-roll-mode="${target.dataset.rollMode}"]`;
        }
      }
    }

    this._saveDraft();
    this._updatePlaceholderState(
      destinationForm === this.sidebarChatForm ? "popout" : "sidebar"
    );

    const sourceForm = this.realControls.parentElement;
    this.realControls.remove();
    this.realMessage.remove();
    this.placeholderControls.remove();
    this.placeholderMessage.remove();

    this._placeComponents(destinationForm, {
      controls: this.realControls,
      message: this.realMessage,
    });
    this._placeComponents(sourceForm, {
      controls: this.placeholderControls,
      message: this.placeholderMessage,
    });

    this._restoreDraft(
      destinationForm === this.sidebarChatForm ? "sidebar" : "popout"
    );

    if (focusSelector) {
      const elementToFocus = destinationForm.querySelector(focusSelector);
      if (elementToFocus) setTimeout(() => elementToFocus.focus(), 0);
    }
  }

  /**
   * Keep draft and  property
   */
  static _saveDraft() {
    const parentForm = this.realControls?.parentElement;
    if (!parentForm) return;
    const location = parentForm === this.sidebarChatForm ? "sidebar" : "popout";
    this.chatDrafts[location].text = this.realMessage.value;
    this.chatDrafts[location].rollMode = game.settings.get("core", "rollMode");
  }

  /**
   * Restore draft and property
   */
  static _restoreDraft(location) {
    const draft = this.chatDrafts[location];
    this.realMessage.value = draft.text;
    game.settings.set("core", "rollMode", draft.rollMode);
    const buttons = this.realControls.querySelectorAll(
      '[data-action="rollMode"]'
    );
    buttons.forEach((btn) => {
      const isPressed = btn.dataset.rollMode === draft.rollMode;
      btn.setAttribute("aria-pressed", isPressed);
    });
  }

  /**
   * Handle roll mode button in popout
   */
  static _onPopoutRollModeClick(event) {
    if (this.realControls?.parentElement !== this.popoutChatForm) return;
    const button = event.target.closest('[data-action="rollMode"]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const newMode = button.dataset.rollMode;
    game.settings.set("core", "rollMode", newMode);
    this.chatDrafts.popout.rollMode = newMode;
    const buttons = this.realControls.querySelectorAll(
      '[data-action="rollMode"]'
    );
    buttons.forEach((btn) => {
      const isPressed = btn.dataset.rollMode === newMode;
      btn.setAttribute("aria-pressed", isPressed);
    });
    this._updatePlaceholderState("sidebar");
  }

  /**
   * Listeners
   */
  static _addEventListeners() {
    this.boundListeners.swap = this._swapChatForms.bind(this);
    this.boundListeners.focus = () => (this.isChatInputFocused = true);
    this.boundListeners.blur = () => {
      this.isChatInputFocused = false;
      this._saveDraft();

      const placeholderForm = this.placeholderControls.parentElement;
      if (placeholderForm?.matches(":hover")) {
        this._swapChatForms({
          currentTarget: placeholderForm,
          type: "synthetic-blur-swap",
        });
      }
    };
    [this.sidebarChatForm, this.popoutChatForm].forEach((form) => {
      form.addEventListener("mouseenter", this.boundListeners.swap);
      form.addEventListener("focusin", this.boundListeners.swap);
    });
    this.realMessage.addEventListener("focus", this.boundListeners.focus);
    this.realMessage.addEventListener("blur", this.boundListeners.blur);
    this.boundListeners.popoutRollModeClick =
      this._onPopoutRollModeClick.bind(this);
    this.popoutChatForm.addEventListener(
      "click",
      this.boundListeners.popoutRollModeClick
    );
  }

  /**
   * Cleanup
   */
  static _cleanup() {
    // Delete listener
    [this.sidebarChatForm, this.popoutChatForm].forEach((form) => {
      form?.removeEventListener("mouseenter", this.boundListeners.swap);
      form?.removeEventListener("focusin", this.boundListeners.swap);
    });
    if (this.realMessage) {
      this.realMessage.removeEventListener("focus", this.boundListeners.focus);
      this.realMessage.removeEventListener("blur", this.boundListeners.blur);
    }
    if (this.popoutChatForm && this.boundListeners.popoutRollModeClick) {
      this.popoutChatForm.removeEventListener(
        "click",
        this.boundListeners.popoutRollModeClick
      );
    }

    // Rstore sidebar
    const finalSidebarForm = document.querySelector("#chat > .chat-form");
    if (finalSidebarForm) {
      this.placeholderControls?.remove();
      this.placeholderMessage?.remove();
      this.realControls?.remove();
      this.realMessage?.remove();
      if (this.realControls && this.realMessage) {
        this._placeComponents(finalSidebarForm, {
          controls: this.realControls,
          message: this.realMessage,
        });
      }
    }

    // Reset property
    this.isFeatureActive = false;
    this.isChatInputFocused = false;
    this.sidebarChatForm = null;
    this.popoutChatForm = null;
    this.realControls = null;
    this.realMessage = null;
    this.placeholderControls = null;
    this.placeholderMessage = null;
    this.anchorControlsPrev = null;
    this.anchorControlsNext = null;
    this.anchorMessagePrev = null;
    this.anchorMessageNext = null;
    this.boundListeners = {};
    this.chatDrafts = {
      sidebar: { text: "", rollMode: "publicroll" },
      popout: { text: "", rollMode: "publicroll" },
    };
  }
}

// Init hool
Hooks.once("init", KeepChatForm.init.bind(KeepChatForm));
