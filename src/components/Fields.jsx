import { useId } from 'react';
import { Form } from 'react-bootstrap';

export function TextField({ label, error, hint, required, className = '', ...input }) {
  const id = useId();
  return (
    <Form.Group controlId={id} className={className}>
      <Form.Label>
        {label}
        {required && <span className="text-danger"> *</span>}
      </Form.Label>
      <Form.Control isInvalid={!!error} {...input} />
      <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
      {hint && !error && <Form.Text muted>{hint}</Form.Text>}
    </Form.Group>
  );
}

export function SelectField({ label, error, required, options, placeholder, className = '', ...input }) {
  const id = useId();
  return (
    <Form.Group controlId={id} className={className}>
      <Form.Label>
        {label}
        {required && <span className="text-danger"> *</span>}
      </Form.Label>
      <Form.Select isInvalid={!!error} {...input}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const opt = typeof o === 'string' ? { value: o, label: o } : o;
          return (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          );
        })}
      </Form.Select>
      <Form.Control.Feedback type="invalid">{error}</Form.Control.Feedback>
    </Form.Group>
  );
}
