mergeInto(LibraryManager.library, {
  VT_ReadFrame: function (state, floats, guests, capacity, previous) {
    var frame = window.vtUnityFrame;
    if (!frame || !frame.version || frame.version === previous) return -1;
    var n = frame.guests ? frame.guests.byteLength : 0;
    if (frame.state.length !== floats || n > capacity) return -2;
    HEAPF32.set(frame.state, state >>> 2);
    if (n) HEAPU8.set(frame.guests, guests);
    return n;
  },
  VT_FrameVersion: function () { return window.vtUnityFrame.version; }
});
