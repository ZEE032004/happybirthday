/* ============================================================
   EDIT THIS FILE — it is the only file you need to customize.
   ============================================================ */
window.CONFIG = {
  /* Names shown inside the app */
  herName: "Iman",         // written on the cake + used in messages
  hisName: "Zee",          // your name (admin)

  /* Number of candles on the cake (1–24) */
  candles: 7,

  /* Names also accepted in the two-person museum unlock form. Authentication
     is handled by the email addresses listed below, not these display names. */
  users: {
    gf:    { loginName: "iman" },
    admin: { loginName: "zee" }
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

  /* SLICE 3 — your poem and timed song */
  poetry: {
    title: "A little poem for you",
    lines: [
      "If stars could speak, they would borrow your light,",
      "and every dawn would softly whisper your name.",
      "In every moment, ordinary or bright,",
      "my favorite thought is always the same.",
      "You make the whole world feel more beautiful, {her}. 💖"
    ],
    song: {
      src: "images/birthday-song.mp3",
      lyrics: [
        { time: 0, text: "Har Panne te khuwab likha ga" },
        { time: 3.74, text: "me tere te kitab likha ga" },
        { time: 6.49, text: "me likha ga k tetho sona lagda ni koi" },
        { time: 9.86, text: "khayal mera tere wangu rkhda ni koi" },
        { time: 13.15, text: "me likha ga k akha teriya da dangya ishq mareez da ilaj v ni koi" },
        { time: 19.78, text: "luka k rkha ga ni tenu ni tu raz wargi" },
        { time: 23.11, text: "sukoon mile sunke tu saaz wargi" },
        { time: 26.92, text: "o wekhdi o duniya jo a k door to" },
        { time: 30.15, text: "lagge ni tu minu jama taj wargi" }
      ]
    }
  },

  /* PHOTOS (put image files in the images/ folder)
     wish    -> the photo shown with slice 1 (leave "" to show a heart instead)
     gallery -> photos for slice 2 (add as many as you like)
     museum  -> separate photos hung on the museum walls (leave [] for placeholders)
     If a file is missing, a cute placeholder is shown instead. */
  photos: {
    wish: "images/her-main.jpg",
    gallery: [
      "images/1.jpg", "images/2.jpg", "images/3.jpg", "images/4.jpg",
      "images/5.jpg", "images/6.jpg", "images/7.jpg", "images/8.jpg",
      "images/9.jpg", "images/10.jpg"
    ],
    galleryNames: [
      { latin: "Cor Meum", english: "My heart" },
      { latin: "Anima Mea", english: "My soul" },
      { latin: "Amor Meus", english: "My love" },
      { latin: "Vita Mea", english: "My life" },
      { latin: "Lux Mea", english: "My light" },
      { latin: "Caelum Meum", english: "My heaven" },
      { latin: "Mundus Meus", english: "My world" },
      { latin: "Corculum Meum", english: "My little heart" },
      { latin: "Amica Mea", english: "My companion" },
      { latin: "Gaudium Meum", english: "My joy" }
    ],
    museum: [
      "images/museum/museum-01.jpg?v=20261202", "images/museum/museum-02.jpg?v=20261202",
      "images/museum/museum-03.jpg?v=20261202", "images/museum/museum-04.jpg?v=20261202",
      "images/museum/museum-05.jpg?v=20261202", "images/museum/museum-06.jpg?v=20261202",
      "images/museum/museum-07.jpg?v=20261202", "images/museum/museum-08.jpg?v=20261202",
      "images/museum/museum-09.jpg?v=20261202", "images/museum/museum-10.jpg?v=20261202",
      "images/museum/museum-11.jpg?v=20261202", "images/museum/museum-12.jpg?v=20261202",
      "images/museum/museum-13.jpg?v=20261202", "images/museum/museum-14.jpg?v=20261202",
      "images/museum/museum-15.jpg?v=20261202", "images/museum/museum-16.jpg?v=20261202",
      "images/museum/museum-17.jpg?v=20261202", "images/museum/museum-18.jpg?v=20261202",
      "images/museum/museum-19.jpg?v=20261202", "images/museum/museum-20.jpg?v=20261202",
      "images/museum/museum-21.jpg?v=20261202", "images/museum/museum-22.jpg?v=20261202"
    ]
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
