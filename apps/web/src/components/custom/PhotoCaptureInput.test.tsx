import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhotoCaptureInput } from './PhotoCaptureInput';

describe('PhotoCaptureInput', () => {
  it('accepts a valid image file and renders preview with remove action', () => {
    const onChange = vi.fn();
    const { rerender } = render(<PhotoCaptureInput value={null} onChange={onChange} />);

    const fileInput = screen.getByLabelText('Foto Bukti WFH') as HTMLInputElement;
    const validFile = new File(['fake-png-bytes'], 'wfh.png', { type: 'image/png' });

    fireEvent.change(fileInput, { target: { files: [validFile] } });
    expect(onChange).toHaveBeenCalledWith(validFile);

    rerender(<PhotoCaptureInput value={validFile} onChange={onChange} />);
    expect(screen.getByAltText('Pratinjau foto bukti WFH')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /hapus/i }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('rejects unsupported file formats with a Bahasa Indonesia error message', () => {
    const onChange = vi.fn();
    render(<PhotoCaptureInput value={null} onChange={onChange} />);

    const fileInput = screen.getByLabelText('Foto Bukti WFH') as HTMLInputElement;
    const pdfFile = new File(['%PDF-1.4'], 'doc.pdf', { type: 'application/pdf' });

    fireEvent.change(fileInput, { target: { files: [pdfFile] } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Format foto harus berupa JPG, PNG, atau WebP.',
    );
  });

  it('rejects files exceeding 5 MB', () => {
    const onChange = vi.fn();
    render(<PhotoCaptureInput value={null} onChange={onChange} />);

    const fileInput = screen.getByLabelText('Foto Bukti WFH') as HTMLInputElement;
    const hugeFile = new File([new Uint8Array(5 * 1024 * 1024 + 10)], 'large.jpg', {
      type: 'image/jpeg',
    });

    fireEvent.change(fileInput, { target: { files: [hugeFile] } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Ukuran foto maksimal 5 MB.');
  });
});
