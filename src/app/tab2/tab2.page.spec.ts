import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '../auth.service';
import { BarcodeService } from '../barcode.service';

import { Tab2Page } from './tab2.page';

describe('Tab2Page', () => {
  it('reveals the answer only after it has been recorded', async () => {
    const answerQuestion = vi
      .fn()
      .mockRejectedValueOnce(new HttpErrorResponse({ status: 503 }))
      .mockResolvedValue({ ok: true });
    TestBed.configureTestingModule({
      providers: [
        { provide: BarcodeService, useValue: { answerQuestion } },
        { provide: AuthService, useValue: {} },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new Tab2Page());

    await page['chooseAnswer']('SI');
    expect(page['answer']()).toBeNull();
    expect(page['error']()).toBe('Servizio non disponibile. Riprova più tardi.');

    await page['chooseAnswer']('NO');
    await page['chooseAnswer']('SI');
    expect(page['answer']()).toBe('NO');
    expect(answerQuestion).toHaveBeenCalledTimes(2);
  });
});
