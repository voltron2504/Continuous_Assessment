# Continuous Assessment App

## Overview
A modern web application that streamlines exam management for students, faculty, and administrators. It provides a seamless experience for:
- **Students**: View exam instructions with a mandatory 10‑second countdown, attempt exams, upload handwritten notes, and view graded results.
- **Faculty**: Create assessments, manage question papers, and download student submissions.
- **Admins**: Access unified data & downloads, with renamed sections for clarity ("Student's Submission" and "Component Wise Reports").

The app emphasizes a **premium UI/UX** with dark mode, glass‑morphism style components, smooth micro‑animations, and clear visual hierarchy.

---

## Key Features
- **Exam Instructions Countdown** – 10‑second timer before the "Accept & Start" button becomes active.
- **No‑Exit Policy** – Prevents tab switching during an exam; answers are cleared if the user attempts to leave.
- **Dynamic PDF Generation** – Question papers and student submissions are generated with black text on white backgrounds for readability.
- **Unified Data Downloads** – Admin and Faculty portals share identical Excel reports and PDF naming conventions.
- **Password Visibility Toggle** – Secure login with optional visibility for password fields.
- **Handwritten Notes Upload** – Students can upload notes as PDF/PNG directly from the exam interface.
- **Responsive Design** – Works across desktop, tablet, and mobile devices with adaptive layouts.
- **Dark/Light Mode** – Automatic theme switching based on user preference.

---

## Tech Stack
- **Frontend**: React, TypeScript, Vite (development server), Tailwind‑CSS (custom utility classes) – *Note: we use vanilla CSS for core styling but Tailwind is leveraged for rapid UI prototyping.*
- **State Management**: React hooks (`useState`, `useEffect`).
- **PDF Generation**: `jsPDF`, `html2pdf.js`.
- **File Handling**: Google Drive API for storing generated PDFs; Firebase Firestore for metadata.
- **Authentication**: Firebase Auth (email/password) with bcryptjs hashing for admin passwords.
- **Build Tools**: Vite, npm scripts (`npm run dev`, `npm run build`).

---

## Getting Started
### Prerequisites
- **Node.js** (v18 or later) and **npm** installed.
- A **Google Cloud** project with Drive API enabled (for PDF storage).
- A **Firebase** project with Firestore and Auth enabled.

### Installation
```bash
# Clone the repository
git clone https://github.com/your-username/continuous-assessment.git
cd continuous-assessment

# Install dependencies
npm install
```

### Environment Variables
Create a `.env` file in the project root with the following keys (replace placeholder values with your actual credentials):
```
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_GOOGLE_DRIVE_CLIENT_ID=your_google_drive_client_id
VITE_GOOGLE_DRIVE_API_KEY=your_google_drive_api_key
```

### Development
```bash
npm run dev
```
Open `http://localhost:3000` in your browser. The app will hot‑reload as you edit files.

### Build for Production
```bash
npm run build
```
The optimized static files will be output to the `dist/` folder, ready for deployment to any static hosting provider (Netlify, Vercel, GitHub Pages, etc.).

---

## Project Structure
```
continuous-assessment/
├─ src/
│  ├─ components/        # Reusable UI components
│  ├─ views/             # Page‑level components (StudentPortal, AdminPortal, FacultyPortal)
│  ├─ services/          # API wrappers (Firebase, Google Drive)
│  └─ utils/             # Helper functions (timer, PDF generation)
├─ public/               # Static assets (images, favicons)
├─ index.html            # Entry HTML file
├─ vite.config.ts        # Vite configuration
└─ README.md             # This documentation
```

---

## Contributing
Contributions are welcome! Please follow these steps:
1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/awesome-feature`).
3. Make your changes and ensure the app still builds.
4. Submit a pull request with a clear description of the changes.

All contributions must adhere to the project's **coding standards** and **design guidelines** (premium UI, accessible color contrast, responsive layout).

---

## License
This project is licensed under the **MIT License**. See the `LICENSE` file for details.

---

## Contact
For questions or support, open an issue on GitHub or contact the maintainer at `your.email@example.com`.
