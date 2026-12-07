import { Col, Row } from 'react-bootstrap';
import { LOCATION_OPTIONS, OUTSIDE_KENYA } from '../utils/counties';
import { SelectField, TextField } from './Fields';

export default function LocationFields({ value, onChange, errors = {}, required, label = '' }) {
  const outside = value.county === OUTSIDE_KENYA;
  return (
    <Row className="g-3">
      <Col md={5}>
        <SelectField
          label={`${label}County`}
          required={required}
          placeholder="Select county"
          options={LOCATION_OPTIONS}
          value={value.county}
          error={errors.county}
          onChange={(e) => onChange({ ...value, county: e.target.value })}
        />
      </Col>
      <Col md={7}>
        <TextField
          label={outside ? `${label}Town and country` : `${label}Town, sub-county or village`}
          required={required}
          value={value.area}
          error={errors.area}
          maxLength={80}
          placeholder={outside ? 'e.g. Dubai, UAE' : 'e.g. Mwingi Town'}
          onChange={(e) => onChange({ ...value, area: e.target.value })}
        />
      </Col>
    </Row>
  );
}
