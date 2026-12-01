/* ============================================================
   EDIT THIS FILE — it is the only file you need to customize.
   ============================================================ */
window.CONFIG = {
  /* Names shown inside the app */
  herName: "Princess",     // written on the cake + used in messages
  hisName: "Zee",          // your name (admin)

  /* Number of candles on the cake (1–24) */
  candles: 7,

  /* Names also accepted in the two-person museum unlock form. Authentication
     is handled by the email addresses listed below, not these display names. */
  users: {
    gf:    { loginName: "princess" },
    admin: { loginName: "admin" }
  },

  /* SLICE 1 — best wishes. {her} and {him} are replaced by the names above. */
  wishes: {
    title: "Happy Birthday, {her}! 🎉",
    lines: [
      "Today the world celebrates the day it got you, and honestly, so do I.",
      "Your smile lights up every room you walk into, and your eyes make every moment feel like magic.",
      "You are the most beautiful person I know, inside and out.",
      "I hope this year is as wonderful, warm and gorgeous as you are. 💖"
    ],
    signature: "Always yours, {him}"
  },

  /* SLICE 1 — a special Happy Birthday message */
  birthday: {
    title: "Happy Birthday, {her}! 🎂",
    lines: [
      "May every wish you make today find its way to come true.",
      "May this year bring you laughter, peace, beautiful memories and endless reasons to smile.",
      "You deserve all the love and happiness the world can hold."
    ]
  },

  /* SLICE 3 — your poem */
  poetry: {
    title: "A little poem for you",
    lines: [
      "If stars could speak, they would borrow your light,",
      "and every dawn would softly whisper your name.",
      "In every moment, ordinary or bright,",
      "my favorite thought is always the same.",
      "You make the whole world feel more beautiful, {her}. 💖"
    ]
  },

  /* PHOTOS (put image files in the images/ folder)
     wish    -> the photo shown with slice 1 (leave "" to show a heart instead)
     gallery -> photos for slice 2 (add as many as you like)
     museum  -> photos hung on the museum walls (leave [] to reuse the gallery)
     If a file is missing, a cute placeholder is shown instead. */
  photos: {
    wish: "images/her-main.jpg",
    gallery: [
      "images/1.jpg", "images/2.jpg", "images/3.jpg", "images/4.jpg",
      "images/5.jpg", "images/6.jpg", "images/7.jpg", "images/8.jpg"
    ],
    museum: []
  },

  /* DANCE MUSIC (optional): put an mp3/m4a in the images/ folder and set its path here.
     The song plays while either of you is doing the Snowman dance, and the dance
     follows its beat. danceBpm = the song's tempo (beats per minute). */
  danceSong: "images/dance.mp3",
  danceBpm: 76,

  /* Emotes available in the 3D museum for each user.
     Options: "dance", "propose" */
  emotes: {
    gf:    ["dance", "party"],
    admin: ["dance", "party", "propose"]
  },

  /* Supabase project settings. Use the project URL and publishable/anon key;
     access is restricted by the database RLS policies, not these values. */
  supabase: {
    url: "https://zjspgacthuzqvruudfds.supabase.co",
    anonKey: "sb_publishable_yt9rFU8K1nJhA_G5cJRqHA_cqt-WubA",
    table: "birthday_state",
    allowedUsers: {
      admin: "ansari124463@gmail.com",
      gf: ["imanyounas52@gmail.com", "zeeshan06042003@gmail.com"]
    }
  }
};
