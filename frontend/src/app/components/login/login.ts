import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { errorText } from '../../api.service';
import { AuthService } from '../../auth';

@Component({ selector: 'app-login', imports: [FormsModule], templateUrl: './login.html', styleUrl: './login.scss' })
export class Login {
  /** Collage photos (stored in public/login). To change a picture, replace the file or edit this list. */
  photos = [
    { src: 'login/post-office-nl-1.jpg', alt: 'A Dutch post office with red PostNL mailboxes', tile: 't1' },
    { src: 'login/happy-gifts.jpg', alt: 'A happy couple opening gifts', tile: 't2' },
    { src: 'login/post-office-nl-2.jpg', alt: 'The old post office in Doorn, the Netherlands', tile: 't3' },
    { src: 'login/staff-parcel.jpg', alt: 'Post office staff handing over a parcel', tile: 't4' },
    { src: 'login/postnl-boxes.jpg', alt: 'Orange PostNL mailboxes', tile: 't5' },
    { src: 'login/post-office-in-1.jpg', alt: 'General Post Office, Bhopal, India', tile: 't6' },
    { src: 'login/post-office-in-2.jpg', alt: 'A village post office in Kerala, India', tile: 't7' },
  ];
  credits = [
    'Varsseveld post office: Ziko, CC BY-SA 4.0',
    'Old post office, Doorn: HenkvD, CC BY-SA 4.0',
    'Gifts: Артем1275, CC BY-SA 4.0',
    'Parcel handover: U.S. Air National Guard, public domain',
    'PostNL mailboxes: Spoorjan, CC BY-SA 3.0',
    'GPO Bhopal: Suyash Dwivedi, CC BY-SA 4.0',
    'Kanattukara post office: Thejeshgn, CC BY-SA 4.0',
  ];

  private auth = inject(AuthService);
  private router = inject(Router);
  username = '';
  password = '';
  error = signal('');
  info = signal('');
  busy = signal(false);

  submit() {
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username, this.password).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: (e) => { this.busy.set(false); this.error.set(errorText(e)); },
    });
  }

  sso() {
    this.error.set('');
    this.info.set('SSO is not configured yet. Please sign in with your username and password.');
  }
}
